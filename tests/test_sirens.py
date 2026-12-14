"""Siren guard (v0.12.0): retries, restart cleanup, emergency silence."""

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
    async_mock_service,
)

DOMAIN = "lumico_sentinel"


async def _setup(hass, options=None):
    entry = MockConfigEntry(domain=DOMAIN, title="LUMICO Sentinel", data={}, options=options or {})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _advance(hass, freezer, seconds):
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()


def _offs(calls):
    return [e for c in calls for e in c.data["entity_id"]]


ALARM_SIREN = {"notify": {"alarm": {"sirens": ["siren.hall"], "siren_seconds": 30}}}


async def test_turn_off_is_repeated_while_siren_reports_on(hass: HomeAssistant, freezer):
    async_mock_service(hass, "siren", "turn_on")
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off")
    await _setup(hass, ALARM_SIREN)
    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    hass.states.async_set("siren.hall", "on")

    await _advance(hass, freezer, 31)          # timer: first turn-off
    assert _offs(offs) == ["siren.hall"]
    await _advance(hass, freezer, 10)          # still "on": command lost, sent again
    await _advance(hass, freezer, 10)
    assert _offs(offs) == ["siren.hall"] * 3
    hass.states.async_set("siren.hall", "off")  # finally quiet
    await _advance(hass, freezer, 10)
    await _advance(hass, freezer, 10)
    assert len(offs) == 3                      # no more commands


async def test_retries_give_up_after_two_minutes(hass: HomeAssistant, freezer):
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "on")
    entry = await _setup(hass)
    await entry.runtime_data.sirens.async_turn_off(["siren.hall"])
    await hass.async_block_till_done()
    for _ in range(20):
        await _advance(hass, freezer, 10)
    assert 10 <= len(offs) <= 14               # every 10 s for about 2 minutes, then stops
    assert not entry.runtime_data.sirens._watch


async def test_new_alarm_wins_over_pending_turn_off(hass: HomeAssistant, freezer):
    ons = async_mock_service(hass, "siren", "turn_on")
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "on")
    entry = await _setup(hass, ALARM_SIREN)
    await entry.runtime_data.sirens.async_turn_off(["siren.hall"])
    await hass.async_block_till_done()
    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    assert len(ons) == 1
    await _advance(hass, freezer, 10)
    assert len(offs) == 1                      # the retry loop does not silence the new alarm


async def test_restart_turns_off_sirens_left_on(hass: HomeAssistant, freezer):
    async_mock_service(hass, "siren", "turn_on")
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off")
    entry = await _setup(hass, ALARM_SIREN)
    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    await _advance(hass, freezer, 2)           # stored
    assert "siren.hall" in entry.runtime_data.sirens._on

    # "restart": unload loses the timer; the siren is still sounding
    assert await hass.config_entries.async_unload(entry.entry_id)
    hass.states.async_set("siren.hall", "unavailable")   # its integration is still loading
    freezer.tick(timedelta(seconds=60))                  # the 30 s have passed meanwhile
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert "siren.hall" in _offs(offs)                   # turned off right after start
    n = len(offs)
    hass.states.async_set("siren.hall", "on")            # comes back still sounding
    await _advance(hass, freezer, 10)
    assert len(offs) == n + 1                            # sent again
    hass.states.async_set("siren.hall", "off")
    await _advance(hass, freezer, 10)
    assert not entry.runtime_data.sirens._watch


async def test_restart_keeps_time_left(hass: HomeAssistant, freezer):
    async_mock_service(hass, "siren", "turn_on")
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off")
    entry = await _setup(hass, ALARM_SIREN)
    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert not offs                                      # 30 s not over yet
    await _advance(hass, freezer, 31)
    assert _offs(offs) == ["siren.hall"]


async def test_silence_all_sirens(hass: HomeAssistant, hass_ws_client, hass_admin_user, freezer):
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "on")
    hass.states.async_set("siren.neighbour_test", "off")  # not Sentinel's: still included
    hass.states.async_set("light.x", "on")
    await _setup(hass)

    resp = await hass.services.async_call(DOMAIN, "sirens_off", {}, blocking=True, return_response=True)
    assert resp["sirens"] == ["siren.hall", "siren.neighbour_test"]
    assert sorted(_offs(offs)) == ["siren.hall", "siren.neighbour_test"]

    # the cards' button works for non-admin users too
    hass_admin_user.groups = []
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": f"{DOMAIN}/sirens/off"})
    m = await ws.receive_json()
    assert m["success"], m
    assert m["result"]["sirens"] == ["siren.hall", "siren.neighbour_test"]


async def test_old_timer_does_not_stop_a_new_alarm(hass: HomeAssistant, freezer):
    """HACS review (Frenck): one timer per siren, replaced by every new alarm."""
    async_mock_service(hass, "siren", "turn_on")
    offs = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off")
    await _setup(hass, ALARM_SIREN)  # 30 s
    a = await hass.services.async_call(
        DOMAIN, "raise", {"key": "a", "severity": "alarm"}, blocking=True, return_response=True
    )
    await hass.async_block_till_done()
    await _advance(hass, freezer, 5)
    await hass.services.async_call(DOMAIN, "ack", {"event_id": a["event_id"]}, blocking=True)
    await hass.async_block_till_done()
    assert len(offs) == 1                       # acknowledged: off
    await _advance(hass, freezer, 5)            # t = 10 s: a new alarm
    await hass.services.async_call(DOMAIN, "raise", {"key": "b", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    await _advance(hass, freezer, 25)           # t = 35 s: past alarm a's old timer
    assert len(offs) == 1                       # b keeps sounding
    await _advance(hass, freezer, 6)            # t = 41 s: b's own 30 s are over
    assert len(offs) == 2

    # without an acknowledgement: a second alarm restarts the siren's time
    await hass.services.async_call(DOMAIN, "raise", {"key": "c", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    await _advance(hass, freezer, 20)
    await hass.services.async_call(DOMAIN, "raise", {"key": "d", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()
    await _advance(hass, freezer, 15)           # 35 s after c, 15 s after d
    assert len(offs) == 2
    await _advance(hass, freezer, 16)           # 31 s after d
    assert len(offs) == 3
