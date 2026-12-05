import pathlib

import custom_components
import pytest

# pytest-homeassistant-custom-component ships its own `custom_components`
# package (testing_config); make this repository's integrations visible too.
_REPO_CC = str(pathlib.Path(__file__).resolve().parents[1] / "custom_components")
if _REPO_CC not in custom_components.__path__:
    custom_components.__path__.insert(0, _REPO_CC)

pytest_plugins = "pytest_homeassistant_custom_component"

@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
def clean_db(hass):
    import os
    for suffix in ("", "-wal", "-shm"):
        p = hass.config.path("lumico_sentinel.db" + suffix)
        if os.path.exists(p):
            os.remove(p)
    yield
