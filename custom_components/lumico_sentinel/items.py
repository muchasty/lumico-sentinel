"""Supervised item definitions (edited in the LUMICO Sentinel panel).

Stored with Home Assistant's storage helper in /config/.storage/lumico_sentinel.items,
so they are part of HA backups. Each item has a type and a type-specific `config`.
"""

from __future__ import annotations

import uuid
from typing import Any
from urllib.parse import urlparse

import voluptuous as vol

from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store

from .const import DOMAIN, SEVERITIES

STORAGE_KEY = f"{DOMAIN}.items"
STORAGE_VERSION = 1

ITEM_TYPES = ("battery", "offline", "safety", "detection", "maintenance", "automation")
SAFETY_CLASSES = ("moisture", "smoke", "gas", "carbon_monoxide")

def _no_control_chars(value: str) -> str:
    if any(ord(c) < 0x20 or ord(c) == 0x7F for c in value):
        raise vol.Invalid("control characters are not allowed")
    return value


def relative_path(value: Any) -> str:
    """A path inside Home Assistant: starts with "/", never "//" or "/\\" (another host)."""
    value = _no_control_chars(cv.string(value).strip())
    if not value.startswith("/") or value[1:2] in ("/", "\\"):
        raise vol.Invalid("must be a relative path starting with /")
    return value


def safe_url(value: Any) -> str:
    """A link the cards may open: a relative path, http:// or https:// only."""
    value = _no_control_chars(cv.string(value).strip())
    if value.startswith("/"):
        return relative_path(value)
    parsed = urlparse(value)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise vol.Invalid("only relative, http:// and https:// URLs are allowed")
    return value


TAP_ACTION = vol.Schema(
    {
        vol.Required("action"): vol.In(("more-info", "navigate", "none")),
        vol.Optional("navigation_path"): relative_path,
    }
)

# tap_action accepted by the raise service (open to non-admin users)
EVENT_TAP_ACTION = vol.Schema(
    {
        vol.Required("action"): vol.In(("more-info", "navigate", "url", "none")),
        vol.Optional("entity"): cv.entity_id,
        vol.Optional("entity_id"): cv.entity_id,
        vol.Optional("navigation_path"): relative_path,
        vol.Optional("url_path"): safe_url,
    }
)

_ENTITY_LIST = vol.All(cv.ensure_list, [cv.entity_id])

CONFIG_SCHEMAS: dict[str, vol.Schema] = {
    "battery": vol.Schema(
        {
            vol.Optional("mode", default="auto"): vol.In(("auto", "selected")),
            vol.Optional("entities", default=list): _ENTITY_LIST,
            vol.Optional("exclude", default=list): _ENTITY_LIST,
            vol.Optional("threshold", default=15): vol.All(vol.Coerce(int), vol.Range(min=1, max=99)),
            vol.Optional("skip_mobile", default=True): bool,
        }
    ),
    "offline": vol.Schema(
        {
            vol.Optional("entities", default=list): _ENTITY_LIST,
            vol.Optional("minutes", default=10): vol.All(vol.Coerce(int), vol.Range(min=1, max=10080)),
            # Some integrations report a lost device as "unknown" instead of "unavailable"
            vol.Optional("count_unknown", default=False): bool,
        }
    ),
    "safety": vol.Schema(
        {
            vol.Optional("device_classes", default=list(SAFETY_CLASSES)): [vol.In(SAFETY_CLASSES)],
            vol.Optional("exclude", default=list): _ENTITY_LIST,
            vol.Optional("offline_minutes", default=30): vol.All(vol.Coerce(int), vol.Range(min=0, max=10080)),
        }
    ),
    "detection": vol.Schema(
        {
            vol.Required("entity"): cv.entity_id,
            vol.Optional("condition", default="above"): vol.In(("above", "below", "equals")),
            vol.Required("value"): vol.Coerce(str),
            vol.Optional("for_minutes", default=0): vol.All(vol.Coerce(int), vol.Range(min=0, max=10080)),
            vol.Optional("window_from"): vol.Any(None, vol.Match(r"^\d{2}:\d{2}$")),
            vol.Optional("window_to"): vol.Any(None, vol.Match(r"^\d{2}:\d{2}$")),
        }
    ),
    "automation": vol.Schema(
        {vol.Required("key"): vol.All(cv.string, vol.Match(r"^[a-z0-9_]{1,64}$"))}
    ),
    "maintenance": vol.Schema(
        {
            vol.Optional("mode", default="from_done"): vol.In(("from_done", "fixed")),
            vol.Optional("every", default=3): vol.All(vol.Coerce(int), vol.Range(min=1, max=1000)),
            vol.Optional("unit", default="mo"): vol.In(("hr", "dy", "wk", "mo", "yr")),
            vol.Optional("start"): vol.Any(None, cv.date),
        }
    ),
}

ITEM_SCHEMA = vol.Schema(
    {
        vol.Optional("id"): cv.string,
        vol.Required("type"): vol.In(ITEM_TYPES),
        vol.Required("name"): vol.All(cv.string, vol.Length(min=1, max=100)),
        vol.Optional("icon", default="mdi:bell-outline"): cv.icon,
        vol.Optional("severity", default="warning"): vol.In(SEVERITIES),
        vol.Optional("image"): vol.Any(None, cv.string),
        vol.Optional("tap_action", default={"action": "more-info"}): TAP_ACTION,
        vol.Optional("enabled", default=True): bool,
        vol.Optional("no_ack", default=False): bool,
        # "default" = channels from the severity rules; "off" = none; or a dict choosing channels
        vol.Optional("notify", default="default"): vol.Any(
            vol.In(("default", "off")),
            vol.Schema({vol.Optional("push", default=True): bool,
                        vol.Optional("email", default=True): bool,
                        vol.Optional("sirens", default=True): bool}),
        ),
        vol.Optional("config", default=dict): dict,
    }
)


def validate_item(data: dict[str, Any]) -> dict[str, Any]:
    item = ITEM_SCHEMA(data)
    cfg = CONFIG_SCHEMAS[item["type"]](item["config"])
    if cfg.get("start") is not None and not isinstance(cfg["start"], str):
        cfg["start"] = cfg["start"].isoformat()
    item["config"] = cfg
    return item


class ItemStore:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.items: dict[str, dict[str, Any]] = {}
        # Per-item runtime data kept by watchers (e.g. maintenance due dates).
        self.runtime: dict[str, dict[str, Any]] = {}

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.items = {i["id"]: i for i in data.get("items", [])}
        self.runtime = data.get("runtime", {})

    async def _save(self) -> None:
        await self._store.async_save({"items": list(self.items.values()), "runtime": self.runtime})

    async def async_set_runtime(self, item_id: str, data: dict[str, Any]) -> None:
        self.runtime[item_id] = data
        await self._save()

    def as_list(self) -> list[dict[str, Any]]:
        return list(self.items.values())

    def by_automation_key(self, key: str) -> dict[str, Any] | None:
        for i in self.items.values():
            if i["type"] == "automation" and i["config"]["key"] == key:
                return i
        return None

    async def async_upsert(self, data: dict[str, Any]) -> dict[str, Any]:
        item = validate_item(data)
        item["id"] = item.get("id") or uuid.uuid4().hex[:12]
        if item["type"] == "automation":
            other = self.by_automation_key(item["config"]["key"])
            if other is not None and other["id"] != item["id"]:
                raise vol.Invalid(f"key already used: {item['config']['key']}")
        self.items[item["id"]] = item
        await self._save()
        return item

    async def async_delete(self, item_id: str) -> bool:
        if self.items.pop(item_id, None) is None:
            return False
        self.runtime.pop(item_id, None)
        await self._save()
        return True
