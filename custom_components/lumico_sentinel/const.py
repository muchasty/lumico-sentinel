"""Constants for LUMICO Sentinel."""

DOMAIN = "lumico_sentinel"
NAME = "LUMICO Sentinel"
DB_FILENAME = "lumico_sentinel.db"

# Dispatcher signal: an event changed (payload: event dict)
SIGNAL_EVENT_CHANGED = f"{DOMAIN}_event_changed"
# Dispatcher signal: summary changed (sensor)
SIGNAL_SUMMARY_CHANGED = f"{DOMAIN}_summary_changed"
# Dispatcher signal: global options changed (cards)
SIGNAL_CONFIG_CHANGED = f"{DOMAIN}_config_changed"

# Severity (priority): higher number = more important
SEVERITIES = ("reminder", "info", "warning", "alarm")
SEVERITY_RANK = {"reminder": 0, "info": 1, "warning": 2, "alarm": 3}

# Event types; order at equal priority (higher = earlier on the list)
TYPES = ("safety", "detection", "offline", "battery", "maintenance", "custom")
TYPE_RANK = {
    "safety": 6,
    "detection": 5,
    "offline": 4,
    "battery": 3,
    "maintenance": 2,
    "custom": 1,
}

DEFAULT_RETENTION_DAYS = 730  # 2 years of archive

# Sirens always stop on their own: continuous sounding is not allowed
# (common limit for alarm sirens is 3 minutes). Acknowledging or clearing
# the event stops them earlier.
SIREN_SECONDS_MIN = 10
SIREN_SECONDS_MAX = 180
SIREN_SECONDS_DEFAULT = 180

# Default global appearance options (shared by all cards)
DEFAULT_OPTIONS = {
    "color_alarm": "#FA3C3C",
    "color_warning": "#F0A028",
    "color_info": "#3D8BFA",
    "color_reminder": "#2EBD6B",
    "color_ok": "#4CC38A",
    "theme": "dark",
    "relief": -0.5,
    "widget_tint": 0.4,
    "border_width": 0,
    "border_color": "#4A4A4A",
    "border_opacity": 1.0,
    "retention_days": DEFAULT_RETENTION_DAYS,
    # Connectivity events are ignored for this long after HA starts
    "startup_grace_minutes": 15,
}
