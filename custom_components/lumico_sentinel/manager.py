"""Event manager: connects the SQLite log with Home Assistant."""

from __future__ import annotations

import asyncio
import logging
from collections import deque
from datetime import timedelta
from typing import Any, Callable

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, EVENT_STATE_CHANGED
from homeassistant.core import CoreState, Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import (
    DOMAIN,
    DB_FILENAME,
    DEFAULT_OPTIONS,
    SIGNAL_EVENT_CHANGED,
    SIGNAL_SUMMARY_CHANGED,
)
from .items import ItemStore
from .notify import Notifier
from .sirens import SirenGuard
from .store import EventStore
from .watchers import WATCHERS, Watcher

_LOGGER = logging.getLogger(__name__)


class SentinelManager:
    """Single place for event operations; all writes go through write_lock."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.store = EventStore(hass.config.path(DB_FILENAME))
        self.write_lock = asyncio.Lock()
        self.summary: dict[str, Any] = {
            "open": 0, "unacked": 0, "active": 0,
            "alarms_unacked": 0, "top_severity": None,
        }
        self.items = ItemStore(hass)
        self.notifier = Notifier(self)
        self.sirens = SirenGuard(self)
        self.watchers: list[Watcher] = []
        self.active_keys: set[str] = set()
        self._unsubs: list[Callable[[], None]] = []
        self._watch_unsubs: list[Callable[[], None]] = []
        self._running = False
        self._backup_active = False
        # State changes are evaluated one by one, in the order they happened (see _on_state_changed).
        self._pending: deque[tuple[list[Watcher], str, Any]] = deque()
        self._worker: asyncio.Task | None = None
        self.eval_lock = asyncio.Lock()

    # ------------------------------------------------------------ start time
    @property
    def ha_started_at(self):
        """When HA finished starting in this run (kept across entry reloads)."""
        return self.hass.data.get(f"{DOMAIN}_started_at") or dt_util.utcnow()

    @property
    def grace_end(self):
        minutes = int(self.options.get("startup_grace_minutes") or 0)
        return self.ha_started_at + timedelta(minutes=minutes)

    # ------------------------------------------------------------ options
    @property
    def options(self) -> dict[str, Any]:
        return {**DEFAULT_OPTIONS, **self.entry.options}

    # ------------------------------------------------------------ lifecycle
    async def async_setup(self) -> None:
        await self.hass.async_add_executor_job(self.store.open)
        await self.items.async_load()
        await self.sirens.async_load()
        self.active_keys = await self.hass.async_add_executor_job(self.store.active_keys)
        await self.notifier.async_start(await self.hass.async_add_executor_job(self.store.list_open))
        await self._refresh_summary()
        self._unsubs.append(
            async_track_time_interval(self.hass, self._purge, timedelta(hours=24))
        )
        if self.hass.state is CoreState.running:
            await self._start_watchers()
        else:
            async def _on_started(_event) -> None:
                await self._start_watchers()

            self._unsubs.append(
                self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _on_started)
            )

    async def _start_watchers(self) -> None:
        self.hass.data.setdefault(f"{DOMAIN}_started_at", dt_util.utcnow())
        self._running = True
        self._watch_unsubs.append(
            self.hass.bus.async_listen(EVENT_STATE_CHANGED, self._on_state_changed)
        )
        self._watch_unsubs.append(
            async_track_time_interval(self.hass, self._tick, timedelta(seconds=30))
        )
        await self.async_reload_items()
        await self.sirens.async_resume()

    async def async_reload_items(self) -> None:
        """Rebuilds watchers from item definitions and re-evaluates states."""
        if not self._running:
            return
        async with self.eval_lock:
            await self._reload_items()

    async def _reload_items(self) -> None:
        self.watchers = [
            WATCHERS[i["type"]](self, i)
            for i in self.items.as_list()
            if i.get("enabled", True) and i["type"] in WATCHERS
        ]
        # Clear events of removed/disabled items and of entities no longer selected.
        by_prefix = {w.prefix: w for w in self.watchers}
        for key in list(self.active_keys):
            item_id = key.split(":", 1)[0]
            if item_id not in self.items.items:
                continue  # raised by an automation, not by an item
            w = by_prefix.get(f"{item_id}:")
            if w is None or not w.owns_key(key):
                await self.async_clear(key)
        for w in self.watchers:
            await w.async_evaluate_all()

    async def async_delete_item(self, item_id: str) -> bool:
        item = self.items.items.get(item_id)
        ok = await self.items.async_delete(item_id)
        if ok and item and item["type"] == "automation" and item["config"]["key"] in self.active_keys:
            await self.async_clear(item["config"]["key"])
        if ok:
            for key in list(self.active_keys):
                if key.startswith(f"{item_id}:"):
                    await self.async_clear(key)
            await self.async_reload_items()
        return ok

    async def async_save_item(self, data: dict[str, Any]) -> dict[str, Any]:
        item = await self.items.async_upsert(data)
        if item["type"] == "automation" and not item.get("enabled", True) and item["config"]["key"] in self.active_keys:
            await self.async_clear(item["config"]["key"])
        await self.async_reload_items()
        return item

    @callback
    def _on_state_changed(self, event: Event) -> None:
        """Runs for every state change in Home Assistant, so it only filters.

        Most changes concern no watcher and cost no task. The relevant ones are
        queued and evaluated one by one, in order: evaluating them in parallel
        let a quick on -> off (a gate opened and closed at once) clear before the
        raise was stored, leaving the event active.
        """
        eid = event.data["entity_id"]
        state = event.data.get("new_state")
        targets = [w for w in self.watchers if w.handles(eid, state)]
        if not targets:
            return
        self._pending.append((targets, eid, state))
        if self._worker is None or self._worker.done():
            self._worker = self.hass.async_create_task(
                self._drain(), name="lumico_sentinel state changes", eager_start=True
            )

    async def _drain(self) -> None:
        while self._pending and self._running:
            targets, eid, state = self._pending.popleft()
            async with self.eval_lock:
                for w in targets:
                    if w not in self.watchers:
                        continue  # items were reloaded meanwhile; the reload re-evaluated states
                    try:
                        await w.async_on_state(eid, state)
                    except Exception:  # noqa: BLE001 — one item must not stop the others
                        _LOGGER.exception("LUMICO Sentinel: evaluating %s for %s failed", eid, w.item.get("name"))

    async def _tick(self, now=None) -> None:
        now = dt_util.utcnow()
        async with self.eval_lock:
            for w in list(self.watchers):
                try:
                    await w.async_tick(now)
                except Exception:  # noqa: BLE001
                    _LOGGER.exception("LUMICO Sentinel: time check for %s failed", w.item.get("name"))

    async def async_unload(self) -> None:
        self._running = False
        self.notifier.async_stop()
        self.sirens.async_unload()
        self._pending.clear()
        while self._watch_unsubs:
            self._watch_unsubs.pop()()
        self.watchers = []
        while self._unsubs:
            self._unsubs.pop()()
        self._backup_active = False
        await self.hass.async_add_executor_job(self.store.close)

    # ------------------------------------------------------------ helpers
    @staticmethod
    def _now() -> str:
        return dt_util.utcnow().isoformat(timespec="seconds")

    async def _refresh_summary(self) -> None:
        self.summary = await self.hass.async_add_executor_job(self.store.summary)
        async_dispatcher_send(self.hass, SIGNAL_SUMMARY_CHANGED, self.summary)

    async def _changed(self, event: dict[str, Any] | None) -> None:
        if event is not None:
            if event.get("cleared_at") is None:
                self.active_keys.add(event["key"])
            else:
                self.active_keys.discard(event["key"])
            async_dispatcher_send(self.hass, SIGNAL_EVENT_CHANGED, event)
        await self._refresh_summary()

    async def _write(self, func, *args):
        async with self.write_lock:
            return await self.hass.async_add_executor_job(func, *args)

    # ------------------------------------------------------------ operations
    async def async_raise(self, data: dict[str, Any]) -> dict[str, Any]:
        event = await self._write(self.store.raise_event, data, self._now())
        await self._changed(event)
        await self.notifier.async_on_raised(event)
        return event

    def item_for_key(self, key: str) -> dict[str, Any] | None:
        """The panel item an event key belongs to (item prefix or automation key)."""
        item = self.items.items.get(key.split(":", 1)[0]) if ":" in key else None
        return item or self.items.by_automation_key(key)

    async def async_raise_external(self, data: dict[str, Any]) -> dict[str, Any] | None:
        """Raise from an automation: an "automation" item with this key supplies defaults."""
        item = self.items.by_automation_key(data["key"])
        if item is not None:
            if not item.get("enabled", True):
                return None
            tap = item.get("tap_action") or {"action": "none"}
            if tap.get("action") == "more-info" and not (tap.get("entity") or data.get("source")):
                tap = {"action": "none"}
            defaults = {
                "type": "custom",
                "severity": item["severity"],
                "title": item["name"],
                "icon": item.get("icon"),
                "tap_action": tap,
                "no_ack": bool(item.get("no_ack")),
            }
            if item.get("image"):
                defaults["image"] = item["image"]
            data = {**defaults, **{k: v for k, v in data.items() if v is not None}}
        data.setdefault("type", "custom")
        data.setdefault("severity", "warning")
        return await self.async_raise(data)

    async def async_clear(self, key: str) -> dict[str, Any] | None:
        event = await self._write(self.store.clear_event, key, self._now())
        await self._changed(event)
        await self.notifier.async_on_ended(event)
        return event

    async def async_ack(self, event_id: int, user: str | None = None) -> dict[str, Any]:
        event = await self._write(self.store.ack_event, event_id, self._now(), user)
        await self._changed(event)
        await self.notifier.async_on_ended(event)
        await self._item_hook(event, "async_on_ack")
        return event

    async def _item_hook(self, event: dict[str, Any] | None, name: str) -> None:
        if not event:
            return
        for w in self.watchers:
            if event["key"].startswith(w.prefix):
                await getattr(w, name)(event)
                break

    async def async_ack_key(self, key: str, user: str | None = None) -> dict[str, Any] | None:
        event = await self._write(self.store.ack_by_key, key, self._now(), user)
        await self._changed(event)
        await self.notifier.async_on_ended(event)
        await self._item_hook(event, "async_on_ack")
        return event

    async def async_unack(self, event_id: int, user: str | None = None) -> dict[str, Any]:
        event = await self._write(self.store.unack_event, event_id, self._now(), user)
        await self._changed(event)
        await self._item_hook(event, "async_on_unack")
        return event

    # ------------------------------------------------------------ reads
    async def async_list(self, include_archive: bool, offset: int, limit: int) -> dict[str, Any]:
        open_events = await self.hass.async_add_executor_job(self.store.list_open)
        result: dict[str, Any] = {"active": open_events, "summary": self.summary}
        if include_archive:
            archive, total = await self.hass.async_add_executor_job(
                self.store.list_archive, offset, limit
            )
            result["archive"] = archive
            result["archive_total"] = total
        return result

    async def async_history(self, event_id: int) -> dict[str, Any]:
        event = await self.hass.async_add_executor_job(self.store.get, event_id)
        history = await self.hass.async_add_executor_job(self.store.history, event_id)
        return {"event": event, "history": history}

    # ------------------------------------------------------------ backup
    async def async_pre_backup(self) -> None:
        """Freezes the main database file for the backup (see EventStore.begin_backup).

        The write lock is held only while the WAL is checkpointed, not for the
        whole backup, so events raised during a backup are stored and notified
        (push, sirens) right away.
        """
        if self._backup_active:
            return
        try:
            async with self.write_lock:
                await self.hass.async_add_executor_job(self.store.begin_backup)
            self._backup_active = True
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Preparing the database for the backup failed")

    async def async_post_backup(self) -> None:
        if not self._backup_active:
            return
        self._backup_active = False
        try:
            await self.hass.async_add_executor_job(self.store.end_backup)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Resuming automatic WAL checkpoints after the backup failed")

    # ------------------------------------------------------------ retention
    async def _purge(self, _now=None) -> None:
        days = int(self.options.get("retention_days") or 0)
        if days <= 0:
            return
        before = (dt_util.utcnow() - timedelta(days=days)).isoformat(timespec="seconds")
        removed = await self._write(self.store.purge, before)
        if removed:
            _LOGGER.info("Removed %s archived events (retention)", removed)
