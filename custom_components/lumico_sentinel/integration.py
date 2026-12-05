"""LUMICO Sentinel — integration setup (kept out of __init__.py so it can be updated remotely)."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN
from .frontend_reg import async_register_frontend
from .manager import SentinelManager
from .services import async_register_services
from .websocket import async_notify_config_changed, async_register_websocket

PLATFORMS: list[Platform] = [Platform.SENSOR]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type SentinelConfigEntry = ConfigEntry[SentinelManager]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Services, websocket commands and cards are registered once."""
    async_register_services(hass)
    async_register_websocket(hass)
    await async_register_frontend(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: SentinelConfigEntry) -> bool:
    manager = SentinelManager(hass, entry)
    await manager.async_setup()
    entry.runtime_data = manager
    hass.data[DOMAIN] = manager
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: SentinelConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        await entry.runtime_data.async_unload()
        hass.data.pop(DOMAIN, None)
    return ok


async def _async_options_updated(hass: HomeAssistant, entry: SentinelConfigEntry) -> None:
    entry.runtime_data.notifier.async_reschedule()
    async_notify_config_changed(hass)
