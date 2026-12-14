"""Robustness fixes (v0.12.0): ordered state evaluation, non-blocking notifications, limits."""

import asyncio

from homeassistant.core import HomeAssistant, ServiceCall
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

DOMAIN = "lumico_sentinel"


async def _setup(hass, options=None):
    entry = MockConfigEntry(domain=DOMAIN, title="LUMICO Sentinel", data={}, options=options or {})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _ws(ws, payload, _n=[7000]):
    _n[0] += 1
    await ws.send_json({"id": _n[0], **payload})
    while True:
        m = await ws.receive_json()
        if m["id"] == _n[0]:
            return m


async def _gate_item(hass, ws, no_ack=False):
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {
        "type": "detection", "name": "Gate open", "no_ack": no_ack,
        "config": {"entity": "binary_sensor.gate", "condition": "equals", "value": "on"}}})
    assert m["success"], m
    await hass.async_block_till_done()


# 1. a quick on -> off must not leave the event active
async def test_quick_open_close_does_not_stick(hass: HomeAssistant, hass_ws_client):
    entry = await _setup(hass)
    hass.states.async_set("binary_sensor.gate", "off")
    ws = await hass_ws_client(hass)
    await _gate_item(hass, ws)
    hass.states.async_set("binary_sensor.gate", "on")
    hass.states.async_set("binary_sensor.gate", "off")
    await hass.async_block_till_done()
    assert not entry.runtime_data.active_keys       # cleared in order
    for _ in range(5):                              # flapping
        hass.states.async_set("binary_sensor.gate", "on")
        hass.states.async_set("binary_sensor.gate", "off")
    await hass.async_block_till_done()
    assert not entry.runtime_data.active_keys
    hass.states.async_set("binary_sensor.gate", "on")
    await hass.async_block_till_done()
    assert len(entry.runtime_data.active_keys) == 1


# 3. unrelated state changes cost no task
async def test_unrelated_state_changes_are_filtered(hass: HomeAssistant, hass_ws_client):
    entry = await _setup(hass)
    hass.states.async_set("binary_sensor.gate", "off")
    ws = await hass_ws_client(hass)
    await _gate_item(hass, ws)
    manager = entry.runtime_data
    tasks_before = len(asyncio.all_tasks())
    for i in range(200):
        hass.states.async_set("sensor.power", str(i))
    assert manager._worker is None or manager._worker.done()
    assert len(asyncio.all_tasks()) <= tasks_before + 1


# 2. sirens never wait for e-mail or phones; the caller is not held up
async def test_slow_email_does_not_delay_sirens(hass: HomeAssistant):
    sirens_on = async_mock_service(hass, "siren", "turn_on")
    hass.states.async_set("siren.hall", "off")
    release = asyncio.Event()
    mails = []

    async def slow_mail(call: ServiceCall) -> None:
        mails.append(call)
        await release.wait()

    hass.services.async_register("email_notifier", "send", slow_mail)
    await _setup(hass, {
        "notify": {"alarm": {"sirens": ["siren.hall"], "email": True}},
        "email": {"account": "notify.mail", "recipients": "a@example.com"},
    })
    await asyncio.wait_for(
        hass.services.async_call(DOMAIN, "raise", {"key": "flood", "severity": "alarm"}, blocking=True),
        timeout=2,
    )  # returns at once although the mail server hangs
    for _ in range(5):
        await asyncio.sleep(0)
    assert len(sirens_on) == 1 and len(mails) == 1
    release.set()
    await hass.async_block_till_done()


async def test_ack_while_push_is_on_its_way_withdraws_it(hass: HomeAssistant, hass_ws_client):
    release = asyncio.Event()
    calls = []

    async def slow_phone(call: ServiceCall) -> None:
        calls.append(call)
        if call.data.get("message") != "clear_notification":
            await release.wait()

    hass.services.async_register("notify", "mobile_app_phone", slow_phone)
    await _setup(hass, {"notify": {"warning": {"push": ["mobile_app_phone"]}}})
    resp = await hass.services.async_call(
        DOMAIN, "raise", {"key": "k", "severity": "warning"}, blocking=True, return_response=True
    )
    await hass.services.async_call(DOMAIN, "ack", {"event_id": resp["event_id"]}, blocking=True)
    release.set()
    await hass.async_block_till_done()
    clears = [c for c in calls if c.data.get("message") == "clear_notification"]
    assert clears and clears[-1].data["data"]["tag"] == f"lumico_sentinel_{resp['event_id']}"


# 6. after a restart, acknowledging still withdraws pushes sent before it
async def test_ack_after_restart_clears_phones(hass: HomeAssistant):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    entry = await _setup(hass, {"notify": {"warning": {"push": ["mobile_app_phone"]}}})
    resp = await hass.services.async_call(
        DOMAIN, "raise", {"key": "k", "severity": "warning"}, blocking=True, return_response=True
    )
    await hass.async_block_till_done()
    assert len(calls) == 1
    # restart: what was sent is forgotten, HA starts later than the event
    hass.data.pop(f"{DOMAIN}_started_at", None)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await asyncio.sleep(1.1)  # stored times have one-second resolution
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.services.async_call(DOMAIN, "ack", {"event_id": resp["event_id"]}, blocking=True)
    await hass.async_block_till_done()
    assert calls[-1].data["message"] == "clear_notification"


async def test_no_clear_for_events_raised_after_start(hass: HomeAssistant):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    await _setup(hass, {"notify": {"alarm": {"push": ["mobile_app_phone"]}}})
    # a warning event: its rule has no phones, nothing was sent, nothing to withdraw
    resp = await hass.services.async_call(
        DOMAIN, "raise", {"key": "k", "severity": "warning"}, blocking=True, return_response=True
    )
    await hass.services.async_call(DOMAIN, "ack", {"event_id": resp["event_id"]}, blocking=True)
    await hass.async_block_till_done()
    assert not calls


# 5. history of an event raised over and over stays bounded
def test_repeat_history_is_trimmed(tmp_path):
    from custom_components.lumico_sentinel.store import MAX_REPEATS_KEPT, EventStore

    store = EventStore(str(tmp_path / "t.db"))
    store.open()
    for i in range(MAX_REPEATS_KEPT + 120):
        ev = store.raise_event({"key": "pump"}, f"2026-12-14T10:{i // 60:02d}:{i % 60:02d}+00:00")
    history = store.history(ev["id"])
    assert ev["count"] == MAX_REPEATS_KEPT + 120
    assert history[0]["kind"] == "raise"
    assert sum(1 for h in history if h["kind"] == "repeat") <= MAX_REPEATS_KEPT + 50
    store.close()


# 4. panel list: counts in one pass, automations scanned at most once a minute
async def test_items_list_counts(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    hass.states.async_set("sensor.a_battery", "50", {"device_class": "battery", "unit_of_measurement": "%"})
    hass.states.async_set("sensor.b_battery", "5", {"device_class": "battery", "unit_of_measurement": "%"})
    hass.states.async_set("binary_sensor.leak", "off", {"device_class": "moisture"})
    ws = await hass_ws_client(hass)
    for item in (
        {"type": "battery", "name": "Batteries", "config": {}},
        {"type": "safety", "name": "Safety", "config": {}},
        {"type": "offline", "name": "Gate", "config": {"entities": ["binary_sensor.gate", "sensor.x"]}},
    ):
        assert (await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": item}))["success"]
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    counts = {i["name"]: i["matched"] for i in m["result"]["items"]}
    assert counts == {"Batteries": 2, "Safety": 1, "Gate": 2}
