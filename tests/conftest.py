import pytest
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
