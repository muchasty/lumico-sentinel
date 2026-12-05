"""Registers the bundled Lovelace cards (no manual resource needed)."""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

from homeassistant.core import HomeAssistant

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).parent / "frontend"
CARDS_FILE = "lumico-sentinel-cards.js"
URL_BASE = f"/{DOMAIN}/frontend"
PANEL_PATH = "lumico-sentinel"


def _file_hash(path: Path) -> str:
    return hashlib.sha1(path.read_bytes()).hexdigest()[:10]


async def async_register_frontend(hass: HomeAssistant) -> None:
    """Serve frontend/ and load the cards module on every dashboard."""
    if getattr(hass, "http", None) is None or "frontend" not in hass.config.components:
        _LOGGER.debug("http/frontend not loaded; cards not registered")
        return
    from homeassistant.components.frontend import add_extra_js_url
    from homeassistant.components.http import StaticPathConfig

    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(FRONTEND_DIR), cache_headers=False)]
    )
    version = await hass.async_add_executor_job(_file_hash, FRONTEND_DIR / CARDS_FILE)
    url = f"{URL_BASE}/{CARDS_FILE}?v={version}"
    add_extra_js_url(hass, url)
    from homeassistant.components import panel_custom

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="lumico-sentinel-panel",
        sidebar_title="Sentinel",
        sidebar_icon="mdi:shield-home-outline",
        module_url=url,
        require_admin=True,
        config={},
    )
    _LOGGER.debug("LUMICO Sentinel cards registered (v=%s)", version)
