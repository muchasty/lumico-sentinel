"""Websocket API for the Lovelace cards."""

from __future__ import annotations

import json
import time
from typing import Any

import voluptuous as vol

from homeassistant.helpers import config_validation as cv

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)

from .const import (
    DEFAULT_OPTIONS,
    DOMAIN,
    SIGNAL_CONFIG_CHANGED,
    SIGNAL_EVENT_CHANGED,
    SIREN_SECONDS_DEFAULT,
    SIREN_SECONDS_MAX,
    SIREN_SECONDS_MIN,
)
from .items import ITEM_SCHEMA
from .store import SentinelError
from .watchers import WATCHERS, Watcher

WS = DOMAIN  # command prefix: lumico_sentinel/<command>


def _manager(hass: HomeAssistant):
    return hass.data.get(DOMAIN)


PRIVATE_OPTIONS = ("notify", "email", "digest")  # admin-only (phones, e-mail addresses)


def _options(hass: HomeAssistant) -> dict[str, Any]:
    """Appearance options for every user (notification settings stripped)."""
    manager = _manager(hass)
    opts = manager.options if manager else dict(DEFAULT_OPTIONS)
    return {k: v for k, v in opts.items() if k not in PRIVATE_OPTIONS}


@callback
def async_notify_config_changed(hass: HomeAssistant) -> None:
    async_dispatcher_send(hass, SIGNAL_CONFIG_CHANGED, _options(hass))


def _not_loaded(connection, msg) -> bool:
    if _manager(connection.hass) is None:
        connection.send_error(msg["id"], "not_loaded", "LUMICO Sentinel is not loaded")
        return True
    return False


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS}/list",
        vol.Optional("archive", default=False): bool,
        vol.Optional("offset", default=0): vol.All(int, vol.Range(min=0)),
        vol.Optional("limit", default=50): vol.All(int, vol.Range(min=1, max=500)),
    }
)
@websocket_api.async_response
async def ws_list(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    result = await _manager(hass).async_list(msg["archive"], msg["offset"], msg["limit"])
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{WS}/history", vol.Required("event_id"): int}
)
@websocket_api.async_response
async def ws_history(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    connection.send_result(msg["id"], await _manager(hass).async_history(msg["event_id"]))


def _ack_command(kind: str):
    @websocket_api.websocket_command(
        {vol.Required("type"): f"{WS}/{kind}", vol.Required("event_id"): int}
    )
    @websocket_api.async_response
    async def handler(hass, connection, msg) -> None:
        if _not_loaded(connection, msg):
            return
        user = connection.user.name if connection.user else None
        manager = _manager(hass)
        func = manager.async_ack if kind == "ack" else manager.async_unack
        try:
            event = await func(msg["event_id"], user)
        except SentinelError as err:
            connection.send_error(msg["id"], err.code, str(err))
            return
        connection.send_result(msg["id"], {"event": event})

    return handler


ws_ack = _ack_command("ack")
ws_unack = _ack_command("unack")


@websocket_api.websocket_command({vol.Required("type"): f"{WS}/subscribe"})
@callback
def ws_subscribe(hass, connection, msg) -> None:
    """Live push of event changes: {"event": {...}, "summary": {...}}."""

    @callback
    def forward(event: dict[str, Any]) -> None:
        manager = _manager(hass)
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {"event": event, "summary": manager.summary if manager else None},
            )
        )

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_EVENT_CHANGED, forward
    )
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): f"{WS}/config"})
@callback
def ws_config(hass, connection, msg) -> None:
    """Global appearance options + change subscription (first message = current)."""

    @callback
    def forward(options: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], options))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_CONFIG_CHANGED, forward
    )
    connection.send_result(msg["id"])
    forward(_options(hass))


# ---------------------------------------------------------------- admin (panel)
OPTION_SCHEMA = vol.Schema(
    {
        vol.Optional("color_alarm"): vol.Match(r"^#[0-9A-Fa-f]{6}$"),
        vol.Optional("color_warning"): vol.Match(r"^#[0-9A-Fa-f]{6}$"),
        vol.Optional("color_info"): vol.Match(r"^#[0-9A-Fa-f]{6}$"),
        vol.Optional("color_reminder"): vol.Match(r"^#[0-9A-Fa-f]{6}$"),
        vol.Optional("theme"): vol.In(("dark", "light")),
        vol.Optional("relief"): vol.All(vol.Coerce(float), vol.Range(min=-1, max=1)),
        vol.Optional("widget_tint"): vol.All(vol.Coerce(float), vol.Range(min=0.1, max=0.5)),
        vol.Optional("border_width"): vol.All(vol.Coerce(int), vol.Range(min=0, max=8)),
        vol.Optional("border_color"): vol.Match(r"^#[0-9A-Fa-f]{6}$"),
        vol.Optional("border_opacity"): vol.All(vol.Coerce(float), vol.Range(min=0.05, max=1)),
        vol.Optional("startup_grace_minutes"): vol.All(vol.Coerce(int), vol.Range(min=0, max=120)),
        vol.Optional("retention_days"): vol.All(vol.Coerce(int), vol.Range(min=1, max=3650)),
        vol.Optional("notify"): {
            vol.In(("alarm", "warning", "info", "reminder")): vol.Schema(
                {
                    vol.Optional("push", default=list): [cv.string],
                    vol.Optional("critical", default=False): bool,
                    vol.Optional("email", default=False): bool,
                    vol.Optional("sirens", default=list): [cv.entity_id],
                    vol.Optional("siren_seconds", default=SIREN_SECONDS_DEFAULT): vol.All(
                        vol.Coerce(int), vol.Clamp(min=SIREN_SECONDS_MIN, max=SIREN_SECONDS_MAX)
                    ),
                }
            )
        },
        vol.Optional("push_off"): [cv.string],
        vol.Optional("email"): vol.Schema(
            {vol.Optional("account", default=""): cv.string, vol.Optional("recipients", default=""): cv.string}
        ),
        vol.Optional("digest"): vol.Schema(
            {
                vol.Optional("enabled", default=False): bool,
                vol.Optional("time", default="09:00"): vol.Match(r"^\d{2}:\d{2}$"),
                vol.Optional("push", default=list): [cv.string],
                vol.Optional("email", default=False): bool,
            }
        ),
    }
)


@websocket_api.websocket_command({vol.Required("type"): f"{WS}/options/get"})
@websocket_api.require_admin
@callback
def ws_options_get(hass, connection, msg) -> None:
    manager = _manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", "LUMICO Sentinel is not loaded")
        return
    connection.send_result(msg["id"], {"options": manager.options})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{WS}/notify/test", vol.Required("severity"): vol.In(("alarm", "warning", "info", "reminder"))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_notify_test(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    connection.send_result(msg["id"], await _manager(hass).notifier.async_test(msg["severity"]))


@websocket_api.websocket_command({vol.Required("type"): f"{WS}/sirens/off"})
@websocket_api.async_response
async def ws_sirens_off(hass, connection, msg) -> None:
    """Emergency button: silence every siren. Open to all users (it only makes the house quieter)."""
    if _not_loaded(connection, msg):
        return
    sirens = await _manager(hass).sirens.async_all_off()
    connection.send_result(msg["id"], {"sirens": sirens})


AUTOMATIONS_CACHE_SECONDS = 60
_CACHE_KEY = f"{DOMAIN}_automations_text"


def _automation_texts(hass) -> list[tuple[dict[str, Any], str]]:
    """Automations that call lumico_sentinel, with their config as text.

    Built at most once a minute: the open panel asks every 30 s, and turning
    every automation's config into text on the event loop each time adds up.
    """
    now = time.monotonic()
    cached = hass.data.get(_CACHE_KEY)
    if cached and now - cached[0] < AUTOMATIONS_CACHE_SECONDS:
        return cached[1]
    texts = []
    comp = hass.data.get("automation")
    for ent in getattr(comp, "entities", []) or []:
        raw = getattr(ent, "raw_config", None)
        if not raw:
            continue
        text = json.dumps(raw, default=str)
        if "lumico_sentinel." in text:
            texts.append(({"entity_id": ent.entity_id, "name": ent.name, "id": raw.get("id")}, text))
    hass.data[_CACHE_KEY] = (now, texts)
    return texts


def _automations_using(hass, key: str) -> list[dict[str, Any]]:
    """Automations whose configuration calls lumico_sentinel with this key."""
    return [info for info, text in _automation_texts(hass) if f'"{key}"' in text]


def _matched_counts(manager, items: list[dict[str, Any]]) -> dict[str, int | None]:
    """How many entities each item supervises, with one pass over all states."""
    counts: dict[str, int | None] = {}
    scanning = []
    for item in items:
        w_cls = WATCHERS.get(item["type"])
        if w_cls is None or item["type"] == "maintenance":
            continue
        try:
            w = w_cls(manager, item)
        except Exception:  # noqa: BLE001
            counts[item["id"]] = None
            continue
        if type(w).entities is Watcher.entities:  # selection by attributes: needs the scan
            scanning.append(w)
            counts[item["id"]] = 0
        else:
            counts[item["id"]] = len(w.entities())
    if scanning:
        for state in manager.hass.states.async_all():
            for w in scanning:
                if w.handles(state.entity_id, state):
                    counts[w.item["id"]] += 1
    return counts


async def _item_view(manager, item, matched: int | None = None):
    active = sum(1 for k in manager.active_keys if k.startswith(f"{item['id']}:"))
    rt = manager.items.runtime.get(item["id"], {})
    if item["type"] == "automation":
        key = item["config"]["key"]
        return {**item, "matched": None, "supervised": True,
                "active_events": 1 if key in manager.active_keys else 0,
                "automations": _automations_using(manager.hass, key),
                "last_at": await manager.hass.async_add_executor_job(manager.store.last_raised, key)}
    return {**item, "matched": matched, "active_events": active,
            "supervised": item["type"] in WATCHERS,
            "next_due": rt.get("next_due"), "last_done": rt.get("last_done")}


@websocket_api.websocket_command({vol.Required("type"): f"{WS}/items/list"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_items_list(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    manager = _manager(hass)
    items = manager.items.as_list()
    counts = _matched_counts(manager, items)
    connection.send_result(
        msg["id"], {"items": [await _item_view(manager, i, counts.get(i["id"])) for i in items]}
    )


@websocket_api.websocket_command(
    {vol.Required("type"): f"{WS}/items/save", vol.Required("item"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_items_save(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    manager = _manager(hass)
    try:
        item = await manager.async_save_item(msg["item"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_item", str(err))
        return
    hass.data.pop(_CACHE_KEY, None)
    connection.send_result(
        msg["id"], {"item": await _item_view(manager, item, _matched_counts(manager, [item]).get(item["id"]))}
    )


@websocket_api.websocket_command(
    {vol.Required("type"): f"{WS}/items/delete", vol.Required("item_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_items_delete(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    ok = await _manager(hass).async_delete_item(msg["item_id"])
    if not ok:
        connection.send_error(msg["id"], "not_found", "Item not found")
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS}/options/set",
        vol.Required("options"): dict,
        vol.Optional("reset", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_options_set(hass, connection, msg) -> None:
    if _not_loaded(connection, msg):
        return
    manager = _manager(hass)
    try:
        patch = OPTION_SCHEMA(msg["options"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_options", str(err))
        return
    base = {} if msg["reset"] else dict(manager.entry.options)
    hass.config_entries.async_update_entry(manager.entry, options={**base, **patch})
    connection.send_result(msg["id"], {"options": manager.options})


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    for handler in (ws_list, ws_history, ws_ack, ws_unack, ws_subscribe, ws_config,
                    ws_items_list, ws_items_save, ws_items_delete, ws_options_set,
                    ws_options_get, ws_notify_test, ws_sirens_off):
        websocket_api.async_register_command(hass, handler)
