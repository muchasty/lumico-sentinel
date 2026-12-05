"""sensor.lumico_sentinel_active — number of open events (widget, automations)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN, NAME, SIGNAL_SUMMARY_CHANGED

ICONS = {
    "alarm": "mdi:bell-alert",
    "warning": "mdi:bell-ring",
    "info": "mdi:bell-badge",
    "reminder": "mdi:bell-outline",
    None: "mdi:bell-check",
}


async def async_setup_entry(
    hass: HomeAssistant, entry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    async_add_entities([SentinelActiveSensor(entry)])


class SentinelActiveSensor(SensorEntity):
    """State = number of events on the active list (active or unacknowledged)."""

    _attr_has_entity_name = True
    _attr_translation_key = "active"
    _attr_should_poll = False
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_active"
        self.entity_id = "sensor.lumico_sentinel_active"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=NAME,
            manufacturer="LUMICO",
            entry_type=DeviceEntryType.SERVICE,
        )

    @property
    def _summary(self) -> dict[str, Any]:
        return self._entry.runtime_data.summary

    @property
    def native_value(self) -> int:
        return self._summary["open"]

    @property
    def icon(self) -> str:
        return ICONS.get(self._summary["top_severity"], "mdi:bell")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        s = self._summary
        return {
            "top_severity": s["top_severity"],
            "unacknowledged": s["unacked"],
            "ongoing": s["active"],
            "unacknowledged_alarms": s["alarms_unacked"],
        }

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL_SUMMARY_CHANGED, self._on_summary)
        )

    @callback
    def _on_summary(self, _summary) -> None:
        self.async_write_ha_state()
