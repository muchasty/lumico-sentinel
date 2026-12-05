from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

DOMAIN = "lumico_sentinel"

async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, title="LUMICO Sentinel", data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry

async def test_flow(hass: HomeAssistant):
    r = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert r["type"] == "form"
    r = await hass.config_entries.flow.async_configure(r["flow_id"], {})
    assert r["type"] == "create_entry"
    await hass.async_block_till_done()
    assert hass.states.get("sensor.lumico_sentinel_active").state == "0"
    r = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert r["type"] == "abort"

async def test_services_ws(hass: HomeAssistant, hass_ws_client):
    entry = await _setup(hass)
    resp = await hass.services.async_call(DOMAIN, "raise",
        {"key": "pompa", "severity": "warning", "title": "Pompa", "icon": "mdi:water-pump",
         "tap_action": {"action": "more-info"}}, blocking=True, return_response=True)
    assert resp["count"] == 1
    await hass.services.async_call(DOMAIN, "raise", {"key": "pompa", "severity": "alarm"}, blocking=True)
    st = hass.states.get("sensor.lumico_sentinel_active")
    assert st.state == "1" and st.attributes["top_severity"] == "alarm"

    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "lumico_sentinel/subscribe"})
    assert (await ws.receive_json())["success"]
    await ws.send_json({"id": 2, "type": "lumico_sentinel/config"})
    m = await ws.receive_json(); assert m["success"]
    m = await ws.receive_json(); assert m["event"]["color_alarm"] == "#FA3C3C"

    await hass.services.async_call(DOMAIN, "clear", {"key": "pompa"}, blocking=True)
    m = await ws.receive_json(); assert m["id"] == 1 and m["event"]["event"]["cleared_at"]
    await ws.send_json({"id": 3, "type": "lumico_sentinel/list", "archive": True})
    m = await ws.receive_json()
    ev = m["result"]["active"][0]; assert ev["count"] == 2 and not ev["acked"]
    await ws.send_json({"id": 4, "type": "lumico_sentinel/ack", "event_id": ev["id"]})
    while True:
        m = await ws.receive_json()
        if m["id"] == 4: break
    assert m["result"]["event"]["archived"]
    assert hass.states.get("sensor.lumico_sentinel_active").state == "0"
    await ws.send_json({"id": 5, "type": "lumico_sentinel/unack", "event_id": ev["id"]})
    while True:
        m = await ws.receive_json()
        if m["id"] == 5: break
    assert not m["result"]["event"]["acked"]
    await ws.send_json({"id": 6, "type": "lumico_sentinel/history", "event_id": ev["id"]})
    while True:
        m = await ws.receive_json()
        if m["id"] == 6: break
    assert [h["kind"] for h in m["result"]["history"]] == ["raise", "repeat", "clear", "ack", "unack"]
    await hass.services.async_call(DOMAIN, "ack", {"key": "pompa"}, blocking=True)
    assert hass.states.get("sensor.lumico_sentinel_active").state == "0"

    # backup hooks + reload
    import importlib; backup = importlib.import_module("custom_components.lumico_sentinel.backup")
    await backup.async_pre_backup(hass); await backup.async_post_backup(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await ws.send_json({"id": 7, "type": "lumico_sentinel/list", "archive": True})
    while True:
        m = await ws.receive_json()
        if m["id"] == 7: break
    assert m["result"]["archive_total"] == 1
    assert await hass.config_entries.async_unload(entry.entry_id)


async def test_frontend_registered(hass: HomeAssistant, hass_client):
    from homeassistant.setup import async_setup_component
    assert await async_setup_component(hass, "http", {})
    hass.config.components.add("frontend")
    from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, UrlManager
    hass.data[DATA_EXTRA_MODULE_URL] = UrlManager(lambda *a: None, [])
    await _setup(hass)
    from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
    urls = list(hass.data[DATA_EXTRA_MODULE_URL].urls)
    url = next(u for u in urls if "lumico-sentinel-cards.js" in u)
    client = await hass_client()
    resp = await client.get(url.split("?")[0])
    assert resp.status == 200
    assert "lumico-sentinel-list-card" in await resp.text()
