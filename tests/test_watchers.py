from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

DOMAIN = "lumico_sentinel"


async def _setup(hass, options=None):
    entry = MockConfigEntry(domain=DOMAIN, title="LUMICO Sentinel", data={}, options=options or {})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _ws(ws, payload, _n=[100]):
    _n[0] += 1
    await ws.send_json({"id": _n[0], **payload})
    while True:
        m = await ws.receive_json()
        if m["id"] == _n[0]:
            return m


async def _active(ws):
    m = await _ws(ws, {"type": f"{DOMAIN}/list"})
    assert "result" in m, m
    return m["result"]["active"]


async def test_battery_and_safety(hass: HomeAssistant, hass_ws_client):
    hass.states.async_set("sensor.t1_battery", "50", {"device_class": "battery", "unit_of_measurement": "%", "friendly_name": "T1 battery"})
    hass.states.async_set("binary_sensor.leak", "off", {"device_class": "moisture", "friendly_name": "Leak"})
    from homeassistant.helpers import entity_registry as er
    er.async_get(hass).async_get_or_create("sensor", "battery_notes", "t1plus", suggested_object_id="t1_battery_plus")
    hass.states.async_set("sensor.t1_battery_plus", "50", {"device_class": "battery", "unit_of_measurement": "%"})
    hass.states.async_set("binary_sensor.rain", "off", {"device_class": "moisture"})
    await _setup(hass)
    ws = await hass_ws_client(hass)

    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "battery", "name": "Battery", "config": {"threshold": 20}}})
    assert m["success"], m
    assert m["result"]["item"]["matched"] == 1
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "safety", "name": "Safety", "severity": "alarm", "config": {"exclude": ["binary_sensor.rain"], "offline_minutes": 0}}})
    safety_id = m["result"]["item"]["id"]
    assert m["result"]["item"]["matched"] == 1

    hass.states.async_set("sensor.t1_battery", "12", {"device_class": "battery", "unit_of_measurement": "%", "friendly_name": "T1 battery"})
    hass.states.async_set("binary_sensor.leak", "on", {"device_class": "moisture", "friendly_name": "Leak"})
    hass.states.async_set("binary_sensor.rain", "on", {"device_class": "moisture"})
    await hass.async_block_till_done()
    act = await _active(ws)
    assert [(e["type"], e["msg_key"], e["title"]) for e in act] == [
        ("safety", "safety_moisture", "Leak"), ("battery", "battery_low", "T1 battery")]
    assert act[1]["params"] == {"level": 12}

    # unavailable and back to the same value: no new occurrence
    hass.states.async_set("binary_sensor.leak", "unavailable", {"device_class": "moisture"})
    await hass.async_block_till_done()
    hass.states.async_set("binary_sensor.leak", "on", {"device_class": "moisture", "friendly_name": "Leak"})
    await hass.async_block_till_done()
    act = await _active(ws)
    assert act[0]["count"] == 1 and act[0]["cleared_at"] is None

    # cleared
    hass.states.async_set("binary_sensor.leak", "off", {"device_class": "moisture"})
    await hass.async_block_till_done()
    act = await _active(ws)
    assert act[0]["cleared_at"] is not None

    # deleting the item clears its events
    m = await _ws(ws, {"type": f"{DOMAIN}/items/delete", "item_id": safety_id})
    assert m["success"]
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    assert [i["type"] for i in m["result"]["items"]] == ["battery"]


async def test_offline_grace(hass: HomeAssistant, hass_ws_client, freezer: FrozenDateTimeFactory):
    hass.states.async_set("light.lamp", "unavailable", {"friendly_name": "Lamp"})
    await _setup(hass, {"startup_grace_minutes": 15})
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "offline", "name": "Lamp", "config": {"entities": ["light.lamp"], "minutes": 10}}})
    assert m["success"]
    assert await _active(ws) == []

    freezer.tick(timedelta(minutes=12))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()  # don't depend on when the 30 s timer fires
    assert await _active(ws) == []  # still in grace

    freezer.tick(timedelta(minutes=4))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()  # don't depend on when the 30 s timer fires
    act = await _active(ws)
    assert len(act) == 1 and act[0]["type"] == "offline" and act[0]["params"] == {"minutes": 10}

    hass.states.async_set("light.lamp", "on", {"friendly_name": "Lamp"})
    await hass.async_block_till_done()
    assert (await _active(ws))[0]["cleared_at"] is not None


async def test_options_set_requires_admin_and_applies(hass: HomeAssistant, hass_ws_client):
    entry = await _setup(hass)
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {"color_alarm": "#112233", "theme": "light"}})
    assert m["success"] and m["result"]["options"]["color_alarm"] == "#112233"
    assert entry.options["theme"] == "light"
    m = await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {"theme": "pink"}})
    assert not m["success"]
    m = await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {}, "reset": True})
    assert m["result"]["options"]["color_alarm"] == "#FA3C3C"


async def test_detection_window_and_for(hass: HomeAssistant, hass_ws_client, freezer: FrozenDateTimeFactory):
    await hass.config.async_set_time_zone("Europe/Warsaw")
    await _setup(hass, {"startup_grace_minutes": 0})
    ws = await hass_ws_client(hass)
    freezer.move_to("2030-12-02 18:30:00+00:00")  # 19:30 local
    hass.states.async_set("cover.gate", "open", {"friendly_name": "Gate"})
    await hass.async_block_till_done()
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "detection", "name": "Brama otwarta",
        "config": {"entity": "cover.gate", "condition": "equals", "value": "open", "for_minutes": 2,
                   "window_from": "20:00", "window_to": "06:00"}}})
    assert m["success"], m
    assert await _active(ws) == []
    freezer.move_to("2030-12-02 19:00:30+00:00")  # 20:00:30 local
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()  # don't depend on when the 30 s timer fires
    act = await _active(ws)
    assert len(act) == 1 and act[0]["title"] == "Brama otwarta" and act[0]["msg_key"] == "detection_equals"
    hass.states.async_set("cover.gate", "closed", {"friendly_name": "Gate"})
    await hass.async_block_till_done()
    assert (await _active(ws))[0]["cleared_at"] is not None


async def test_detection_threshold(hass: HomeAssistant, hass_ws_client, freezer: FrozenDateTimeFactory):
    hass.states.async_set("sensor.pump", "10", {"unit_of_measurement": "W"})
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "detection", "name": "Pompa",
        "severity": "alarm", "config": {"entity": "sensor.pump", "condition": "above", "value": "500", "for_minutes": 1}}})
    hass.states.async_set("sensor.pump", "620", {"unit_of_measurement": "W"})
    await hass.async_block_till_done()
    assert await _active(ws) == []
    hass.states.async_set("sensor.pump", "unavailable", {})
    await hass.async_block_till_done()
    hass.states.async_set("sensor.pump", "640", {"unit_of_measurement": "W"})
    freezer.tick(timedelta(seconds=70))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()  # don't depend on when the 30 s timer fires
    act = await _active(ws)
    assert len(act) == 1 and act[0]["params"] == {"state": "640 W", "value": "500"}


async def test_maintenance_from_done(hass: HomeAssistant, hass_ws_client, freezer: FrozenDateTimeFactory):
    await hass.config.async_set_time_zone("Europe/Warsaw")
    await _setup(hass)
    ws = await hass_ws_client(hass)
    freezer.move_to("2026-12-02 12:00:00+00:00")
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "maintenance", "name": "Filtr",
        "severity": "info", "config": {"mode": "from_done", "every": 1, "unit": "wk"}}})
    assert m["result"]["item"]["next_due"].startswith("2026-12-09T08:00")
    freezer.move_to("2026-12-09 07:01:00+00:00")  # 08:01 local
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()  # don't depend on when the 30 s timer fires
    act = await _active(ws)
    assert len(act) == 1 and act[0]["type"] == "maintenance"
    ev_id = act[0]["id"]
    freezer.move_to("2026-12-10 10:00:00+00:00")
    m = await _ws(ws, {"type": f"{DOMAIN}/ack", "event_id": ev_id})
    assert m["success"]
    assert await _active(ws) == []
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    assert m["result"]["items"][0]["next_due"].startswith("2026-12-17T08:00")
    # restore from archive -> previous due date, active again
    m = await _ws(ws, {"type": f"{DOMAIN}/unack", "event_id": ev_id})
    act = await _active(ws)
    assert len(act) == 1 and act[0]["cleared_at"] is None and not act[0]["acked"]
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    assert m["result"]["items"][0]["next_due"].startswith("2026-12-09T08:00")


async def test_maintenance_fixed_month_end():
    from custom_components.lumico_sentinel.watchers import add_interval
    from datetime import datetime
    a = datetime(2026, 1, 31, 8)
    assert [add_interval(a, k, "mo").strftime("%d.%m") for k in (1, 2, 3)] == ["28.02", "31.03", "30.04"]
    assert add_interval(datetime(2028, 2, 29, 8), 1, "yr").strftime("%d.%m.%Y") == "28.02.2029"


async def test_no_ack_disappears(hass: HomeAssistant, hass_ws_client):
    hass.states.async_set("binary_sensor.gate", "off", {"device_class": "door", "friendly_name": "Gate"})
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "detection", "name": "Brama otwarta",
        "no_ack": True, "config": {"entity": "binary_sensor.gate", "condition": "equals", "value": "on"}}})
    hass.states.async_set("binary_sensor.gate", "on", {"device_class": "door", "friendly_name": "Gate"})
    await hass.async_block_till_done()
    act = await _active(ws)
    assert len(act) == 1 and act[0]["no_ack"] is True
    st = hass.states.get("sensor.lumico_sentinel_active")
    assert st.attributes["unacknowledged"] == 0
    hass.states.async_set("binary_sensor.gate", "off", {"device_class": "door", "friendly_name": "Gate"})
    await hass.async_block_till_done()
    assert await _active(ws) == []
    m = await _ws(ws, {"type": f"{DOMAIN}/list", "archive": True})
    assert m["result"]["archive_total"] == 0


def test_schema_migration(tmp_path):
    import sqlite3
    from custom_components.lumico_sentinel.store import EventStore
    db = tmp_path / "old.db"
    c = sqlite3.connect(db)
    c.executescript("CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, type TEXT NOT NULL, severity TEXT NOT NULL, msg_key TEXT, params TEXT, title TEXT, message TEXT, icon TEXT, image TEXT, source TEXT, tap_action TEXT, raised_at TEXT NOT NULL, last_at TEXT NOT NULL, cleared_at TEXT, acked_at TEXT, count INTEGER NOT NULL DEFAULT 1);"
                    "INSERT INTO events(key,type,severity,raised_at,last_at) VALUES('k','custom','info','2026-01-01','2026-01-01');")
    c.commit(); c.close()
    s = EventStore(str(db)); s.open()
    ev = s.list_open()[0]
    assert ev["no_ack"] is False
    s.close()


async def test_automation_item_defaults(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "automation", "name": "Pompa oczyszczalni",
        "icon": "mdi:water-pump", "severity": "warning", "tap_action": {"action": "none"},
        "config": {"key": "pompa_oczyszczalni"}}})
    assert m["success"], m
    item = m["result"]["item"]
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "automation", "name": "X", "config": {"key": "pompa_oczyszczalni"}}})
    assert not m["success"]  # duplicate key
    await hass.services.async_call(DOMAIN, "raise", {"key": "pompa_oczyszczalni", "message": "7 min"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    act = await _active(ws)
    assert (act[0]["title"], act[0]["icon"], act[0]["severity"], act[0]["type"]) == ("Pompa oczyszczalni", "mdi:water-pump", "warning", "custom")
    await hass.services.async_call(DOMAIN, "raise", {"key": "pompa_oczyszczalni", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    act = await _active(ws)
    assert act[0]["severity"] == "alarm" and act[0]["count"] == 2
    m = await _ws(ws, {"type": f"{DOMAIN}/items/list"})
    assert m["result"]["items"][0]["active_events"] == 1 and m["result"]["items"][0]["last_at"]
    # disabled: further raises ignored, active event cleared
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {**{k: item[k] for k in ("id", "type", "name", "icon", "severity", "tap_action", "config")}, "enabled": False}})
    assert (await _active(ws))[0]["cleared_at"] is not None
    # unknown key still works as before
    await hass.services.async_call(DOMAIN, "raise", {"key": "other"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    assert any(e["key"] == "other" and e["severity"] == "warning" for e in await _active(ws))


async def test_reminder_severity_sorts_last(hass: HomeAssistant, hass_ws_client):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await hass.services.async_call(DOMAIN, "raise", {"key": "r", "severity": "reminder"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    await hass.services.async_call(DOMAIN, "raise", {"key": "i", "severity": "info"}, blocking=True)
    act = await _active(ws)
    assert [e["key"] for e in act] == ["i", "r"]
    await hass.services.async_call(DOMAIN, "clear", {"key": "i"}, blocking=True)
    await hass.services.async_call(DOMAIN, "ack", {"key": "i"}, blocking=True)
    assert hass.states.get("sensor.lumico_sentinel_active").attributes["top_severity"] == "reminder"


async def test_notifications(hass: HomeAssistant, hass_ws_client):
    from pytest_homeassistant_custom_component.common import async_mock_service
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    mails = async_mock_service(hass, "email_notifier", "send")
    sirens_on = async_mock_service(hass, "siren", "turn_on")
    sirens_off = async_mock_service(hass, "siren", "turn_off")
    hass.states.async_set("siren.hall", "off")
    entry = await _setup(hass)
    ws = await hass_ws_client(hass)
    m = await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {
        "notify": {"alarm": {"push": ["mobile_app_phone"], "critical": True, "email": True, "sirens": ["siren.hall"], "siren_seconds": 0},
                   "warning": {"push": ["mobile_app_phone"]}},
        "email": {"account": "notify.mail", "recipients": "a@example.com"}}})
    assert m["success"], m
    # private options are not sent to cards
    await ws.send_json({"id": 9001, "type": f"{DOMAIN}/config"})
    _ws.__defaults__[0][0] = 9001
    msg = await ws.receive_json()
    while msg.get("type") != "event":
        msg = await ws.receive_json()
    assert "notify" not in msg["event"] and "email" not in msg["event"]

    await hass.services.async_call(DOMAIN, "raise", {"key": "k", "severity": "warning", "title": "Brama"}, blocking=True)

    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(calls) == 1 and calls[0].data["title"] == "Brama" and "priority" not in calls[0].data["data"]
    await hass.services.async_call(DOMAIN, "raise", {"key": "k", "severity": "warning"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(calls) == 1  # repeat: no new push
    await hass.services.async_call(DOMAIN, "raise", {"key": "k", "severity": "alarm"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(calls) == 2 and calls[1].data["data"]["channel"] == "alarm_stream"
    assert len(mails) == 1 and mails[0].data["recipients"] == "a@example.com"
    assert len(sirens_on) == 1
    ev_id = calls[1].data["data"]["tag"].rsplit("_", 1)[1]
    assert "actions" not in calls[1].data["data"]  # no "Acknowledge" button on phones
    await _ws(ws, {"type": f"{DOMAIN}/ack", "event_id": int(ev_id)})
    await hass.async_block_till_done()
    act = await _active(ws)
    assert act[0]["acked"]
    assert calls[-1].data["message"] == "clear_notification" and len(sirens_off) == 1
    # test endpoint never touches sirens
    m = await _ws(ws, {"type": f"{DOMAIN}/notify/test", "severity": "alarm"})
    assert m["result"]["push"] == ["mobile_app_phone"] and len(sirens_on) == 1


async def test_push_off_device(hass: HomeAssistant, hass_ws_client):
    from pytest_homeassistant_custom_component.common import async_mock_service
    calls = async_mock_service(hass, "notify", "mobile_app_a")
    calls_b = async_mock_service(hass, "notify", "mobile_app_b")
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {
        "notify": {"warning": {"push": ["mobile_app_a", "mobile_app_b"]}}, "push_off": ["mobile_app_b"]}})
    await hass.services.async_call(DOMAIN, "raise", {"key": "x", "severity": "warning"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    assert len(calls) == 1 and len(calls_b) == 0


async def test_item_channels(hass: HomeAssistant, hass_ws_client):
    from pytest_homeassistant_custom_component.common import async_mock_service
    calls = async_mock_service(hass, "notify", "mobile_app_a")
    mails = async_mock_service(hass, "email_notifier", "send")
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/options/set", "options": {
        "notify": {"alarm": {"push": ["mobile_app_a"], "email": True}},
        "email": {"account": "notify.mail", "recipients": "a@example.com"}}})
    m = await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "automation", "name": "Tylko mail", "severity": "alarm",
        "notify": {"push": False, "email": True, "sirens": False}, "config": {"key": "only_mail"}}})
    assert m["success"], m
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "automation", "name": "Cisza", "severity": "alarm",
        "notify": "off", "config": {"key": "quiet"}}})
    await hass.services.async_call(DOMAIN, "raise", {"key": "only_mail"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    await hass.services.async_call(DOMAIN, "raise", {"key": "quiet"}, blocking=True)
    assert len(calls) == 0 and len(mails) == 1


async def test_offline_count_unknown(hass: HomeAssistant, hass_ws_client, freezer: FrozenDateTimeFactory):
    hass.states.async_set("sensor.inv", "21.9", {"friendly_name": "Falownik"})
    await _setup(hass, {"startup_grace_minutes": 0})
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "offline", "name": "Falownik",
        "config": {"entities": ["sensor.inv"], "minutes": 10, "count_unknown": True}}})
    hass.states.async_set("sensor.inv", "unknown", {"friendly_name": "Falownik"})
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=5))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()
    assert await _active(ws) == []
    freezer.tick(timedelta(minutes=6))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    await hass.data[DOMAIN]._tick()
    assert len(await _active(ws)) == 1
    hass.states.async_set("sensor.inv", "18.2", {"friendly_name": "Falownik"})
    await hass.async_block_till_done()
    assert (await _active(ws))[0]["cleared_at"] is not None


async def test_no_ack_hide_by_hand(hass: HomeAssistant, hass_ws_client):
    """An acknowledged no_ack event is hidden while active, deleted on clear,
    and shown again when raised again before it clears."""
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await _ws(ws, {"type": f"{DOMAIN}/items/save", "item": {"type": "automation", "name": "Pump soon",
        "severity": "info", "no_ack": True, "config": {"key": "pump_soon"}}})
    await hass.services.async_call(DOMAIN, "raise", {"key": "pump_soon"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    act = await _active(ws)
    assert len(act) == 1 and act[0]["no_ack"] is True
    m = await _ws(ws, {"type": f"{DOMAIN}/ack", "event_id": act[0]["id"]})
    assert m["success"], m
    assert await _active(ws) == []
    st = hass.states.get("sensor.lumico_sentinel_active")
    assert st.attributes["unacknowledged"] == 0
    # raised again while hidden (the clear never came): back on the list
    await hass.services.async_call(DOMAIN, "raise", {"key": "pump_soon"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    act = await _active(ws)
    assert len(act) == 1 and act[0]["acked"] is False and act[0]["count"] == 2
    # hide again, then clear: gone without a trace
    await _ws(ws, {"type": f"{DOMAIN}/ack", "event_id": act[0]["id"]})
    await hass.services.async_call(DOMAIN, "clear", {"key": "pump_soon"}, blocking=True)
    assert await _active(ws) == []
    m = await _ws(ws, {"type": f"{DOMAIN}/list", "archive": True})
    assert m["result"]["archive_total"] == 0
    # next raise is a fresh event
    await hass.services.async_call(DOMAIN, "raise", {"key": "pump_soon"}, blocking=True)
    await hass.async_block_till_done()  # notifications are sent in the background
    act = await _active(ws)
    assert len(act) == 1 and act[0]["count"] == 1
