"""Item watchers: turn entity states into Sentinel events.

Rules (see design doc, "restart resilience"):
- `unavailable` / `unknown` is "no data": it never raises or clears a
  safety / battery event; only the connectivity check looks at it.
- An event is raised only when its condition is true and no active event
  exists for the key, so a sensor that disappears and comes back with the
  same value does not add an occurrence (×N).
- Connectivity events are not raised during the startup grace period;
  unavailability that began before or during startup is counted from the
  moment HA started.
"""

from __future__ import annotations

import calendar
from datetime import date, datetime, time, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import State
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

if TYPE_CHECKING:
    from .manager import SentinelManager

NO_DATA = (STATE_UNAVAILABLE, STATE_UNKNOWN)


class Watcher:
    """Base class: one instance per supervised item."""

    event_type = "custom"

    def __init__(self, manager: "SentinelManager", item: dict[str, Any]) -> None:
        self.manager = manager
        self.hass = manager.hass
        self.item = item
        self.cfg: dict[str, Any] = item["config"]
        self.prefix = f"{item['id']}:"

    # --- entity selection
    def handles(self, entity_id: str, state: State | None) -> bool:
        return False

    def entities(self) -> list[str]:
        return [s.entity_id for s in self.hass.states.async_all() if self.handles(s.entity_id, s)]

    def owns_key(self, key: str) -> bool:
        """Whether an active event key still belongs to this item's selection."""
        eid = key[len(self.prefix):].split(":")[-1]
        return self.handles(eid, self.hass.states.get(eid))

    # --- evaluation
    async def async_on_state(self, entity_id: str, state: State | None) -> None:
        """Called for every state change of an entity this watcher handles."""

    async def async_evaluate_all(self) -> None:
        for eid in self.entities():
            await self.async_on_state(eid, self.hass.states.get(eid))

    async def async_tick(self, now: datetime) -> None:
        """Time-based checks (connectivity thresholds)."""

    async def async_on_ack(self, event: dict[str, Any]) -> None:
        """An event of this item was acknowledged."""

    async def async_on_unack(self, event: dict[str, Any]) -> None:
        """An event of this item was restored from the archive."""

    # --- helpers
    def key(self, entity_id: str, kind: str = "") -> str:
        return f"{self.prefix}{kind + ':' if kind else ''}{entity_id}"

    async def _raise(self, key: str, state: State | None, msg_key: str, params: dict[str, Any],
                     event_type: str | None = None, severity: str | None = None,
                     icon: str | None = None, title: str | None = None) -> None:
        if key in self.manager.active_keys:
            return
        item = self.item
        tap = item.get("tap_action") or {"action": "more-info"}
        if tap.get("action") == "more-info":
            tap = {"action": "more-info", "entity": state.entity_id} if state else {"action": "none"}
        data = {
            "key": key,
            "type": event_type or self.event_type,
            "severity": severity or item["severity"],
            "title": title or (state.name if state else item["name"]),
            "msg_key": msg_key,
            "params": params,
            "icon": icon or item.get("icon"),
            "tap_action": tap,
            "no_ack": bool(item.get("no_ack")),
        }
        if item.get("image"):
            data["image"] = item["image"]
        if state is not None:
            data["source"] = state.entity_id
        await self.manager.async_raise(data)

    async def _clear(self, key: str) -> None:
        if key in self.manager.active_keys:
            await self.manager.async_clear(key)

    # --- connectivity (shared by offline and safety)
    def _unavailable_since(self, state: State) -> datetime:
        return max(state.last_changed, self.manager.ha_started_at)

    async def _check_contact(self, state: State | None, minutes: int, now: datetime,
                             kind: str = "", count_unknown: bool = False) -> None:
        if state is None:
            return
        key = self.key(state.entity_id, kind)
        lost = state.state == STATE_UNAVAILABLE or (count_unknown and state.state == STATE_UNKNOWN)
        if not lost:
            if state.state != STATE_UNKNOWN:
                await self._clear(key)
            return
        if now < self.manager.grace_end:
            return
        if now - self._unavailable_since(state) >= timedelta(minutes=minutes):
            await self._raise(key, state, "no_contact", {"minutes": minutes},
                              event_type="offline",
                              severity=None if not kind else "warning",
                              icon=None if not kind else "mdi:wifi-off")


class BatteryWatcher(Watcher):
    event_type = "battery"

    def __init__(self, manager, item) -> None:
        super().__init__(manager, item)
        self._registry = er.async_get(self.hass)
        self._selected = set(self.cfg.get("entities") or [])
        self._exclude = set(self.cfg.get("exclude") or [])

    def handles(self, entity_id: str, state: State | None) -> bool:
        if entity_id in self._exclude:
            return False
        if self.cfg.get("mode") == "selected":
            return entity_id in self._selected
        if not entity_id.startswith("sensor.") or state is None:
            return False
        if state.attributes.get("device_class") != "battery":
            return False
        if state.attributes.get("unit_of_measurement") != "%":
            return False
        entry = self._registry.async_get(entity_id)
        if entry is not None:
            # Battery Notes mirrors existing battery sensors (`*_battery_plus`): skip duplicates.
            if entry.platform == "battery_notes":
                return False
            if self.cfg.get("skip_mobile", True) and entry.platform == "mobile_app":
                return False
        return True

    async def async_on_state(self, entity_id: str, state: State | None) -> None:
        if state is None or state.state in NO_DATA:
            return
        key = self.key(entity_id)
        if entity_id.startswith("binary_sensor."):
            low = state.state == "on"
            level = None
        else:
            try:
                level = float(state.state)
            except ValueError:
                return
            low = level < self.cfg["threshold"]
        if low:
            if level is None:
                await self._raise(key, state, "battery_low_binary", {})
            else:
                await self._raise(key, state, "battery_low", {"level": round(level)})
        else:
            await self._clear(key)


class SafetyWatcher(Watcher):
    event_type = "safety"

    def __init__(self, manager, item) -> None:
        super().__init__(manager, item)
        self._classes = set(self.cfg.get("device_classes") or [])
        self._exclude = set(self.cfg.get("exclude") or [])

    def handles(self, entity_id: str, state: State | None) -> bool:
        return (
            entity_id.startswith("binary_sensor.")
            and entity_id not in self._exclude
            and state is not None
            and state.attributes.get("device_class") in self._classes
        )

    async def async_on_state(self, entity_id: str, state: State | None) -> None:
        if state is None:
            return
        minutes = self.cfg.get("offline_minutes") or 0
        if minutes:
            await self._check_contact(state, minutes, dt_util.utcnow(), kind="offline")
        if state.state in NO_DATA:
            return
        key = self.key(entity_id)
        if state.state == "on":
            dc = state.attributes.get("device_class")
            await self._raise(key, state, f"safety_{dc}", {})
        else:
            await self._clear(key)

    async def async_tick(self, now: datetime) -> None:
        minutes = self.cfg.get("offline_minutes") or 0
        if not minutes:
            return
        for eid in self.entities():
            await self._check_contact(self.hass.states.get(eid), minutes, now, kind="offline")


class OfflineWatcher(Watcher):
    event_type = "offline"

    def __init__(self, manager, item) -> None:
        super().__init__(manager, item)
        self._selected = set(self.cfg.get("entities") or [])

    def handles(self, entity_id: str, state: State | None) -> bool:
        return entity_id in self._selected

    def entities(self) -> list[str]:
        return sorted(self._selected)

    async def async_on_state(self, entity_id: str, state: State | None) -> None:
        await self._check_contact(state, self.cfg["minutes"], dt_util.utcnow(),
                                  count_unknown=bool(self.cfg.get("count_unknown")))

    async def async_tick(self, now: datetime) -> None:
        for eid in self._selected:
            await self._check_contact(self.hass.states.get(eid), self.cfg["minutes"], now,
                                      count_unknown=bool(self.cfg.get("count_unknown")))


def _in_window(now_local: datetime, start: str | None, end: str | None) -> bool:
    if not start or not end:
        return True
    t = now_local.strftime("%H:%M")
    if start <= end:
        return start <= t < end
    return t >= start or t < end  # crosses midnight


class DetectionWatcher(Watcher):
    """Sensor state condition, optionally held for N minutes and limited to a time window."""

    event_type = "detection"

    def __init__(self, manager, item) -> None:
        super().__init__(manager, item)
        self._eid = self.cfg["entity"]
        self._since: datetime | None = None

    def handles(self, entity_id: str, state: State | None) -> bool:
        return entity_id == self._eid

    def entities(self) -> list[str]:
        return [self._eid]

    def _cond(self, state: State | None) -> bool | None:
        if state is None or state.state in NO_DATA:
            return None
        cond, value = self.cfg["condition"], str(self.cfg["value"]).strip()
        if cond == "equals":
            try:
                return float(state.state) == float(value)
            except ValueError:
                return state.state.strip().lower() == value.lower()
        try:
            cur, ref = float(state.state), float(value)
        except ValueError:
            return None
        return cur > ref if cond == "above" else cur < ref

    async def async_on_state(self, entity_id: str, state: State | None) -> None:
        c = self._cond(state)
        if c is None:
            return
        if not c:
            self._since = None
            await self._clear(self.key(self._eid))
            return
        if self._since is None:
            self._since = max(state.last_changed, self.manager.ha_started_at)
        await self._check(dt_util.utcnow())

    async def async_tick(self, now: datetime) -> None:
        if self._since is not None:
            await self._check(now)

    async def _check(self, now: datetime) -> None:
        state = self.hass.states.get(self._eid)
        if state is None or self._since is None:
            return
        if now - self._since < timedelta(minutes=self.cfg.get("for_minutes") or 0):
            return
        if not _in_window(dt_util.as_local(now), self.cfg.get("window_from"), self.cfg.get("window_to")):
            return
        unit = state.attributes.get("unit_of_measurement")
        shown = f"{state.state} {unit}" if unit else state.state
        await self._raise(self.key(self._eid), state, f"detection_{self.cfg['condition']}",
                          {"state": shown, "value": self.cfg["value"]}, title=self.item["name"])


# ---------------------------------------------------------------- maintenance
DUE_HOUR = 8  # day-based tasks become due at 08:00 local time


def add_interval(base: datetime, n: int, unit: str) -> datetime:
    if unit == "hr":
        return base + timedelta(hours=n)
    if unit == "dy":
        return base + timedelta(days=n)
    if unit == "wk":
        return base + timedelta(weeks=n)
    months = n if unit == "mo" else 12 * n
    y, m = divmod(base.month - 1 + months, 12)
    y, m = base.year + y, m + 1
    day = min(base.day, calendar.monthrange(y, m)[1])
    return base.replace(year=y, month=m, day=day)


def _at_due_hour(d: date) -> datetime:
    return datetime.combine(d, time(DUE_HOUR), tzinfo=dt_util.get_default_time_zone())


class MaintenanceWatcher(Watcher):
    """Recurring task: due date from the last completion (from_done) or a fixed rhythm."""

    event_type = "maintenance"
    KEY = "task"

    def handles(self, entity_id: str, state: State | None) -> bool:
        return False

    def entities(self) -> list[str]:
        return []

    def owns_key(self, key: str) -> bool:
        return key == self.key(self.KEY)

    def _sig(self) -> str:
        c = self.cfg
        return f"{c['mode']}|{c['every']}|{c['unit']}|{c.get('start') or ''}"

    def _anchor(self) -> datetime:
        start = self.cfg.get("start")
        d = date.fromisoformat(start) if start else dt_util.now().date()
        return _at_due_hour(d)

    def next_fixed(self, after: datetime, inclusive: bool) -> datetime:
        anchor, n, unit = self._anchor(), self.cfg["every"], self.cfg["unit"]
        k, due = 0, anchor
        while (due < after if inclusive else due <= after) and k < 100000:
            k += 1
            due = add_interval(anchor, n * k, unit)
        return due

    def next_from(self, base: datetime) -> datetime:
        n, unit = self.cfg["every"], self.cfg["unit"]
        nxt = add_interval(dt_util.as_local(base), n, unit)
        return nxt if unit == "hr" else _at_due_hour(nxt.date())

    @property
    def runtime(self) -> dict[str, Any]:
        return self.manager.items.runtime.get(self.item["id"], {})

    async def _save(self, data: dict[str, Any]) -> None:
        await self.manager.items.async_set_runtime(self.item["id"], data)

    async def async_evaluate_all(self) -> None:
        rt = self.runtime
        if rt.get("sig") != self._sig() or not rt.get("next_due"):
            now = dt_util.now()
            if self.cfg["mode"] == "fixed":
                today = _at_due_hour(now.date())
                due = self.next_fixed(today, inclusive=True)
            else:
                due = self.next_from(now)
            rt = {**rt, "sig": self._sig(), "next_due": due.isoformat(), "prev_next_due": None}
            await self._save(rt)
            if dt_util.utcnow() < due:
                await self._clear(self.key(self.KEY))  # schedule changed: not due any more
        await self.async_tick(dt_util.utcnow())

    async def async_tick(self, now: datetime) -> None:
        due = self.runtime.get("next_due")
        if due and now >= dt_util.parse_datetime(due):
            await self._raise(self.key(self.KEY), None, "maintenance_due",
                              {"due": due, "every": self.cfg["every"], "unit": self.cfg["unit"]},
                              title=self.item["name"])

    async def async_on_ack(self, event: dict[str, Any]) -> None:
        now = dt_util.now()
        rt = self.runtime
        due = (self.next_fixed(now, inclusive=False) if self.cfg["mode"] == "fixed"
               else self.next_from(now))
        await self._save({**rt, "prev_next_due": rt.get("next_due"), "prev_last_done": rt.get("last_done"),
                          "next_due": due.isoformat(), "last_done": now.isoformat()})
        await self.manager.async_clear(event["key"])

    async def async_on_unack(self, event: dict[str, Any]) -> None:
        rt = self.runtime
        if rt.get("prev_next_due"):
            await self._save({**rt, "next_due": rt["prev_next_due"], "last_done": rt.get("prev_last_done"),
                              "prev_next_due": None})
        await self.async_tick(dt_util.utcnow())


WATCHERS: dict[str, type[Watcher]] = {
    "battery": BatteryWatcher,
    "safety": SafetyWatcher,
    "offline": OfflineWatcher,
    "detection": DetectionWatcher,
    "maintenance": MaintenanceWatcher,
}
