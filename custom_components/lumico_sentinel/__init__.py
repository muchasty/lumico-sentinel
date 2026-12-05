"""LUMICO Sentinel — central event, alarm and maintenance list for Home Assistant.

All logic lives in integration.py; this file only re-exports the entry points
and is not expected to change.
"""

from .integration import (  # noqa: F401
    CONFIG_SCHEMA,
    async_setup,
    async_setup_entry,
    async_unload_entry,
)
