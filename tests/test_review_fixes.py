"""Fixes from the HACS review (v0.11.1)."""

import threading
from datetime import timedelta

import pytest
import voluptuous as vol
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


async def _ws(ws, payload, _n=[5000]):
    _n[0] += 1
    await ws.send_json({"id": _n[0], **payload})
    while True:
        m = await ws.receive_json()
        if m["id"] == _n[0]:
            return m


# 1. last_raised is read in the executor, not on the event loop
async def test_items_list_reads_db_in_executor(hass: HomeAssistant, hass_ws_client):
    entry = await _setup(hass)
    store = entry.runtime_data.store
    threads = []
    orig = store.last_raised

    def spy(key):
        threads.append(threading.current_thread() is threading.main_thread())
        return orig(key)

    store.last_raised = spy
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {
        "type": "automation", "name": "Pump", "config": {"key": "pump"}}})
    assert m["success"], m
    await hass.services.async_call(DOMAIN, "raise", {"key": "pump"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    assert m["result"]["items"][0]["last_at"]
    assert threads and not any(threads)  # never on the event loop thread


# 2. sirens always stop on their own: 10-180 s, no "until acknowledged"
def test_siren_seconds_limits():
    from custom_components.lumico_sentinel.sirens import siren_seconds

    assert siren_seconds(None) == 180
    assert siren_seconds(0) == 10
    assert siren_seconds(5) == 10
    assert siren_seconds(60) == 60
    assert siren_seconds(3600) == 180
    assert siren_seconds("x") == 180


async def test_siren_stops_without_ack(hass: HomeAssistant, hass_ws_client, freezer):
    sirens_on = async_mock_service(hass, "siren", "turn_on")
    sirens_off = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off", {"supported_features": 16})  # DURATION
    hass.states.async_set("siren.garage", "off", {"supported_features": 0})
    await _setup(hass)
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {
        "notify": {"alarm": {"sirens": ["siren.hall", "siren.garage"], "siren_seconds": 0}}}})
    assert m["success"], m
    m = await _ws(ws, {"type": f"{DOMAIN}/options/get"})
    assert m["result"]["options"]["notify"]["alarm"]["siren_seconds"] == 10  # old "0" is clamped

    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)

    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(sirens_on) == 2
    with_duration = next(c for c in sirens_on if c.data["entity_id"] == ["siren.hall"])
    assert with_duration.data["duration"] == 10
    plain = next(c for c in sirens_on if c.data["entity_id"] == ["siren.garage"])
    assert "duration" not in plain.data

    freezer.tick(timedelta(seconds=11))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    # stopped without anyone acknowledging
    assert sorted(e for c in sirens_off for e in c.data["entity_id"]) == ["siren.garage", "siren.hall"]


# 3. an alarm raised during a backup is notified right away
async def test_alarm_during_backup_is_notified(hass: HomeAssistant):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    entry = await _setup(hass, options={"notify": {"alarm": {"push": ["mobile_app_phone"]}}})
    manager = entry.runtime_data
    from custom_components.lumico_sentinel import backup

    await backup.async_pre_backup(hass)
    assert not manager.write_lock.locked()
    pragma = manager.store._db.execute("PRAGMA wal_autocheckpoint").fetchone()[0]
    assert pragma == 0

    await hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True)

    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(calls) == 1

    await backup.async_post_backup(hass)
    pragma = manager.store._db.execute("PRAGMA wal_autocheckpoint").fetchone()[0]
    assert pragma == 1000


# 4. tap_action links: relative, http: and https: only
@pytest.mark.parametrize(
    "tap",
    [
        {"action": "url", "url_path": "javascript:alert(1)"},
        {"action": "url", "url_path": "JavaScript:alert(1)"},
        {"action": "url", "url_path": "data:text/html,x"},
        {"action": "url", "url_path": "//evil.example"},
        {"action": "url", "url_path": "/\\evil.example"},
        {"action": "navigate", "navigation_path": "https://evil.example"},
        {"action": "navigate", "navigation_path": "//evil.example"},
        {"action": "call-service"},
        {"action": "url", "url_path": "https://x.example", "extra": 1},
    ],
)
async def test_raise_rejects_unsafe_tap_action(hass: HomeAssistant, tap):
    await _setup(hass)
    with pytest.raises(vol.Invalid):
        await hass.services.async_call(DOMAIN, "raise", {"key": "k", "tap_action": tap}, blocking=True)
        await hass.async_block_till_done()  # notifications are sent in the background


@pytest.mark.parametrize(
    "tap",
    [
        {"action": "url", "url_path": "https://example.com/a?b=1"},
        {"action": "url", "url_path": "http://192.168.2.31:8123"},
        {"action": "url", "url_path": "/local/report.html"},
        {"action": "navigate", "navigation_path": "/dashboard-smarthome/mikrotik"},
        {"action": "more-info", "entity": "sensor.x"},
        {"action": "none"},
    ],
)
async def test_raise_accepts_safe_tap_action(hass: HomeAssistant, tap):
    await _setup(hass)
    resp = await hass.services.async_call(
        DOMAIN, "raise", {"key": "k", "tap_action": tap}, blocking=True, return_response=True
    )
    assert resp["count"] == 1
