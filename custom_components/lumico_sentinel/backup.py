"""HA backup platform: consistent copy of /config/lumico_sentinel.db."""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .const import DOMAIN


async def async_pre_backup(hass: HomeAssistant) -> None:
    """Before a backup: pause writes and checkpoint the WAL."""
    manager = hass.data.get(DOMAIN)
    if manager is not None:
        await manager.async_pre_backup()


async def async_post_backup(hass: HomeAssistant) -> None:
    """After a backup: resume writes."""
    manager = hass.data.get(DOMAIN)
    if manager is not None:
        await manager.async_post_backup()
