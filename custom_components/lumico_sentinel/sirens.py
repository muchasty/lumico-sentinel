"""Siren guard: sirens turned on by Sentinel always go quiet again.

Escalation, from the most reliable step:
1. Sirens that support a duration get it with the turn-on command, so the
   device stops on its own even if Home Assistant is gone.
2. A timer turns them off after the configured time (10-180 s).
3. Acknowledging or clearing the event turns them off earlier.
4. Every turn-off is watched: while a siren still reports "on", the command
   is repeated every RETRY_SECONDS until it reports "off" or the deadline
   passes (a lost Zigbee/Wi-Fi command is sent again).
5. Sirens Sentinel turned on are stored. After a restart, the ones whose
   time has passed are turned off (with a longer deadline, because their
   integration may still be loading); the others get a new timer.
6. "Silence all sirens" (button in the cards and panel, service
   lumico_sentinel.sirens_off) turns off every siren entity in Home
   Assistant, not only Sentinel's, with the same retries. Events are not
   acknowledged.

Nothing here can stop a siren that no longer receives any command; that is
what step 1 is for.

Commands are sent without waiting for the siren to answer (blocking=False):
an unreachable siren must never hold up Sentinel. Whether it obeyed is read
from its state by the retry loop.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any, Callable

from homeassistant.const import STATE_OFF, STATE_ON
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIREN_SECONDS_DEFAULT, SIREN_SECONDS_MAX, SIREN_SECONDS_MIN

if TYPE_CHECKING:
    from .manager import SentinelManager

_LOGGER = logging.getLogger(__name__)

STORAGE_KEY = f"{DOMAIN}.sirens"
STORAGE_VERSION = 1

# SirenEntityFeature.DURATION (not imported, to keep "siren" out of the manifest)
SIREN_FEATURE_DURATION = 16
RETRY_SECONDS = 10
RETRY_WINDOW = timedelta(minutes=2)


def siren_seconds(value: Any) -> int:
    """Siren duration from a rule: default when missing, always within the limit.

    There is no "until acknowledged" setting: a siren must stop on its own.
    """
    if value is None:
        return SIREN_SECONDS_DEFAULT
    try:
        seconds = int(value)
    except (TypeError, ValueError):
        return SIREN_SECONDS_DEFAULT
    return max(SIREN_SECONDS_MIN, min(SIREN_SECONDS_MAX, seconds))


class SirenGuard:
    def __init__(self, manager: "SentinelManager") -> None:
        self.manager = manager
        self.hass: HomeAssistant = manager.hass
        self._store: Store[dict[str, Any]] = Store(self.hass, STORAGE_VERSION, STORAGE_KEY)
        self._on: dict[str, str] = {}             # siren turned on by Sentinel -> planned end (ISO)
        self._timers: dict[str, Callable[[], None]] = {}
        self._watch: dict[str, datetime] = {}     # siren that must go off -> give up after
        self._tick_unsub: Callable[[], None] | None = None

    # ------------------------------------------------------------ lifecycle
    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self._on = dict(data.get("on") or {})

    async def async_resume(self) -> None:
        """After Home Assistant started: finish what a restart interrupted."""
        now = dt_util.utcnow()
        grace = timedelta(minutes=int(self.manager.options.get("startup_grace_minutes") or 0))
        overdue = []
        for entity_id, until in list(self._on.items()):
            end = dt_util.parse_datetime(until) or now
            if end <= now:
                overdue.append(entity_id)
            else:
                self._schedule_off(entity_id, (end - now).total_seconds())
        if overdue:
            _LOGGER.info("LUMICO Sentinel: turning off sirens left on before the restart: %s", overdue)
            await self.async_turn_off(overdue, window=grace + RETRY_WINDOW)

    @callback
    def async_unload(self) -> None:
        while self._timers:
            _, cancel = self._timers.popitem()
            cancel()
        if self._tick_unsub:
            self._tick_unsub()
            self._tick_unsub = None
        self._watch.clear()

    async def _save(self) -> None:
        # Written at once (tiny file): a delayed save could be lost by a quick restart.
        await self._store.async_save({"on": dict(self._on)})

    # ------------------------------------------------------------ on
    async def async_turn_on(self, sirens: list[str], seconds: Any) -> None:
        """Turns sirens on for a limited time."""
        seconds = siren_seconds(seconds)
        with_duration = [
            e for e in sirens
            if (st := self.hass.states.get(e)) is not None
            and int(st.attributes.get("supported_features") or 0) & SIREN_FEATURE_DURATION
        ]
        plain = [e for e in sirens if e not in with_duration]
        try:
            if with_duration:
                await self.hass.services.async_call(
                    "siren", "turn_on", {"entity_id": with_duration, "duration": seconds}, blocking=False
                )
            if plain:
                await self.hass.services.async_call("siren", "turn_on", {"entity_id": plain}, blocking=False)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("LUMICO Sentinel: sirens failed: %s", err)
        until = (dt_util.utcnow() + timedelta(seconds=seconds)).isoformat()
        for entity_id in sirens:
            self._watch.pop(entity_id, None)  # a new alarm wins over an older turn-off
            self._on[entity_id] = until
            self._schedule_off(entity_id, seconds)
        await self._save()

    def _schedule_off(self, entity_id: str, seconds: float) -> None:
        if cancel := self._timers.pop(entity_id, None):
            cancel()

        async def _off(_now) -> None:
            self._timers.pop(entity_id, None)
            await self.async_turn_off([entity_id])

        self._timers[entity_id] = async_call_later(self.hass, max(0.0, seconds), _off)

    # ------------------------------------------------------------ off
    async def async_turn_off(self, sirens: list[str], window: timedelta = RETRY_WINDOW) -> None:
        """Turns sirens off now and keeps repeating it while they still report "on"."""
        if not sirens:
            return
        give_up = dt_util.utcnow() + window
        for entity_id in sirens:
            if cancel := self._timers.pop(entity_id, None):
                cancel()
            self._on.pop(entity_id, None)
            self._watch[entity_id] = max(give_up, self._watch.get(entity_id, give_up))
        await self._save()
        await self._send_off(sirens)
        if self._tick_unsub is None:
            self._tick_unsub = async_track_time_interval(
                self.hass, self._tick, timedelta(seconds=RETRY_SECONDS)
            )

    async def async_all_off(self) -> list[str]:
        """Emergency: every siren entity in Home Assistant, plus the ones Sentinel turned on."""
        sirens = sorted({s.entity_id for s in self.hass.states.async_all("siren")} | set(self._on))
        _LOGGER.info("LUMICO Sentinel: silencing all sirens: %s", sirens)
        await self.async_turn_off(sirens)
        return sirens

    async def _send_off(self, sirens: list[str]) -> None:
        try:
            await self.hass.services.async_call("siren", "turn_off", {"entity_id": sirens}, blocking=False)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("LUMICO Sentinel: sirens off failed: %s", err)

    async def _tick(self, _now=None) -> None:
        now = dt_util.utcnow()
        again: list[str] = []
        for entity_id, give_up in list(self._watch.items()):
            state = self.hass.states.get(entity_id)
            if state is not None and state.state == STATE_OFF:
                self._watch.pop(entity_id)
            elif now >= give_up:
                self._watch.pop(entity_id)
                if state is not None and state.state == STATE_ON:
                    _LOGGER.warning(
                        "LUMICO Sentinel: %s still reports on after repeated turn-off commands", entity_id
                    )
            elif state is not None and state.state == STATE_ON:
                again.append(entity_id)
            # unavailable / unknown / not loaded yet: wait for it until give_up
        if again:
            await self._send_off(again)
        if not self._watch and self._tick_unsub:
            self._tick_unsub()
            self._tick_unsub = None
