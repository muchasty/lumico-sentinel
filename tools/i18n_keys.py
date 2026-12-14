"""Source (English) strings for translations, in a fixed order.

Each language file in i18n_langs/ holds a list of translations in the same order.
build_translations.py maps them onto the strings.json structure.
"""

KEYS = [
    "Central list of events, alarms and maintenance. Add supervised items after the integration is created.",  # 0
    "LUMICO Sentinel is already configured.",  # 1
    "Active",  # 2
    "Highest priority",  # 3
    "High",  # 4
    "Medium",  # 5
    "Low",  # 6
    "Unacknowledged",  # 7
    "Ongoing",  # 8
    "Unacknowledged alarms",  # 9
    "LUMICO Sentinel is not loaded.",  # 10
    "Event not found ({detail}).",  # 11
    "An active event already exists for this key ({detail}).",  # 12
    "The event database is closed.",  # 13
    "Info (low)",  # 14
    "Warning (medium)",  # 15
    "Alarm (high)",  # 16
    "Safety",  # 17
    "Sensor state",  # 18
    "Connectivity",  # 19
    "Battery",  # 20
    "Maintenance",  # 21
    "Custom",  # 22
    "Raise event",  # 23
    "Adds an event to the Sentinel list. Raising the same key again increases the ×N counter.",  # 24
    "Key",  # 25
    "Unique source identifier (deduplication).",  # 26
    "Severity",  # 27
    "Event priority.",  # 28
    "Type",  # 29
    "Event kind (affects order at equal priority).",  # 30
    "Title",  # 31
    "Text, or a mapping of language codes to texts (e.g. en, pl).",  # 32
    "Message",  # 33
    "Icon",  # 34
    "mdi icon.",  # 35
    "Source entity",  # 36
    "Entity the event relates to.",  # 37
    "Tap action",  # 38
    "E.g. navigate or more-info.",  # 39
    "Message key",  # 40
    "Translation key (instead of text).",  # 41
    "Parameters",  # 42
    "Message parameters.",  # 43
    "Image",  # 44
    "Item image path, e.g. /local/lumico_sentinel/filter.jpg.",  # 45
    "Clear event",  # 46
    "Marks the event as cleared. Unacknowledged events stay listed until acknowledged.",  # 47
    "Event key.",  # 48
    "Acknowledge",  # 49
    "Acknowledges an event (by key or ID).",  # 50
    "Event ID.",  # 51
    "Restore to active",  # 52
    "Removes the acknowledgement; the event returns to the active list.",  # 53
    "No acknowledgement needed",  # 54
    "Informational event: shown while active, removed without a trace when it clears.",  # 55
    "Reminder",  # 56
    "Reminder (lowest)",  # 57
    "Silence all sirens",  # 58
    "Turns off every siren in Home Assistant and repeats the command for up to 2 minutes while a siren still reports on. Events are not acknowledged.",  # 59
]
