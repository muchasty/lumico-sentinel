"""Services for automations: lumico_sentinel.raise / clear / ack / unack / sirens_off."""

from __future__ import annotations

import voluptuous as vol

from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
)
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN, SEVERITIES, TYPES
from .items import EVENT_TAP_ACTION
from .store import SentinelError

TEXT = vol.Any(cv.string, {cv.string: cv.string})  # text or {en: .., pl: ..}

RAISE_SCHEMA = vol.Schema(
    {
        vol.Required("key"): cv.string,
        vol.Optional("severity"): vol.In(SEVERITIES),
        vol.Optional("type"): vol.In(TYPES),
        vol.Optional("title"): TEXT,
        vol.Optional("message"): TEXT,
        vol.Optional("msg_key"): cv.string,
        vol.Optional("params"): dict,
        vol.Optional("icon"): cv.icon,
        vol.Optional("image"): cv.string,
        vol.Optional("source"): cv.entity_id,
        vol.Optional("tap_action"): EVENT_TAP_ACTION,
        vol.Optional("no_ack"): cv.boolean,
    }
)
CLEAR_SCHEMA = vol.Schema({vol.Required("key"): cv.string})
ACK_SCHEMA = vol.All(
    vol.Schema(
        {vol.Optional("key"): cv.string, vol.Optional("event_id"): vol.Coerce(int)}
    ),
    cv.has_at_least_one_key("key", "event_id"),
)
UNACK_SCHEMA = vol.Schema({vol.Required("event_id"): vol.Coerce(int)})
SIRENS_OFF_SCHEMA = vol.Schema({})


def _manager(hass: HomeAssistant):
    manager = hass.data.get(DOMAIN)
    if manager is None:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="not_loaded"
        )
    return manager


def _wrap(err: SentinelError) -> HomeAssistantError:
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=err.code,
        translation_placeholders={"detail": str(err)},
    )


async def _user_name(hass: HomeAssistant, call: ServiceCall) -> str | None:
    if call.context.user_id:
        user = await hass.auth.async_get_user(call.context.user_id)
        if user:
            return user.name
    return None


def async_register_services(hass: HomeAssistant) -> None:
    async def handle_raise(call: ServiceCall) -> ServiceResponse:
        event = await _manager(hass).async_raise_external(dict(call.data))
        if event is None:  # the item for this key is disabled
            return {"event_id": None, "count": 0}
        return {"event_id": event["id"], "count": event["count"]}

    async def handle_clear(call: ServiceCall) -> None:
        await _manager(hass).async_clear(call.data["key"])

    async def handle_ack(call: ServiceCall) -> None:
        manager = _manager(hass)
        user = await _user_name(hass, call)
        try:
            if "event_id" in call.data:
                await manager.async_ack(call.data["event_id"], user)
            else:
                await manager.async_ack_key(call.data["key"], user)
        except SentinelError as err:
            raise _wrap(err) from err

    async def handle_unack(call: ServiceCall) -> None:
        user = await _user_name(hass, call)
        try:
            await _manager(hass).async_unack(call.data["event_id"], user)
        except SentinelError as err:
            raise _wrap(err) from err

    hass.services.async_register(
        DOMAIN, "raise", handle_raise, schema=RAISE_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(DOMAIN, "clear", handle_clear, schema=CLEAR_SCHEMA)
    hass.services.async_register(DOMAIN, "ack", handle_ack, schema=ACK_SCHEMA)
    hass.services.async_register(DOMAIN, "unack", handle_unack, schema=UNACK_SCHEMA)

    async def handle_sirens_off(call: ServiceCall) -> ServiceResponse:
        return {"sirens": await _manager(hass).sirens.async_all_off()}

    hass.services.async_register(
        DOMAIN, "sirens_off", handle_sirens_off, schema=SIRENS_OFF_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )
