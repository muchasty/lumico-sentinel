# LUMICO Sentinel

A central supervision and notification hub for Home Assistant. Sentinel watches batteries, offline devices, safety sensors, custom conditions, maintenance schedules, and events sent from your own automations. It keeps one event list with acknowledgement and history, and sends each event to the right channels: mobile push, email, sirens, and a daily digest.

> Status: beta (0.10.x). Used daily on a production installation. Feedback welcome.

<p align="center">
  <img src="docs/images/list-card.png" alt="Event list card" width="380">
  &nbsp;
  <img src="docs/images/widget-card.png" alt="Widget card with expanded list" width="380">
</p>

## Screenshots

The sidebar panel "Sentinel", which holds active events, supervised items, notifications and appearance settings:

![Sentinel panel: events and supervised items](docs/images/panel-events-items.png)

![Sentinel panel: notifications and settings](docs/images/panel-notifications-settings.png)

| Acknowledge with a slider | Pick what to supervise | Edit a supervised item |
|:---:|:---:|:---:|
| <img src="docs/images/acknowledge.png" alt="Acknowledge dialog" width="260"> | <img src="docs/images/item-types.png" alt="Item types" width="260"> | <img src="docs/images/item-editor.png" alt="Item editor" width="260"> |

*Screenshots show a demo configuration with fictional devices.*

## Features

- **One event list.** Events carry four severities: `alarm`, `warning`, `info` and `reminder`. Acknowledgement happens in the browser or the app, with a slide-to-confirm control. Every event is kept in a local SQLite archive.
- **Supervision items**, configured in the UI with no YAML:
  - `battery`: low battery across all devices, or a selected list, with a threshold and exclusions.
  - `offline`: an entity that is `unavailable` (and optionally `unknown`) for N minutes.
  - `safety`: smoke, gas, CO and moisture sensors, chosen by device class.
  - `detection`: any entity above, below or equal to a value. Optional hold time and time window.
  - `maintenance`: a recurring reminder every N days, weeks or months.
  - `automation`: events raised from your own automations with `lumico_sentinel.raise` and `lumico_sentinel.clear`.
- **Notification channels per item:**
  - mobile push, with critical alerts on Android and iOS;
  - email via the `email_notifier` custom integration;
  - sirens, for 10 to 180 seconds. They always stop on their own, and earlier when the event is acknowledged or cleared (see "Sirens" below);
  - a daily HTML digest of open events.

  Each mobile device can be muted in the panel.
- **"No acknowledgement needed"** items clear automatically when the condition ends. You can also hide one by hand: tap it and use the slider in the dialog. A hidden event comes back if it is raised again.
- **Admin sidebar panel "Sentinel"** with sections for active events, supervision items, notifications and appearance.
- **Lovelace cards:**
  - `custom:lumico-sentinel-list-card`: the full event list and archive.
  - `custom:lumico-sentinel-widget-card`: a compact top-priority widget. It can hide itself when there are no events, and a tap opens the list. The list closes by itself after 30 seconds without a touch (`popup_timeout`, 0 = never) and shortly after the last event on it is handled.
  - `custom:lumico-sentinel-popup-card`: a full-screen alarm pop-up for wall tablets. It can wake the screen in Fully Kiosk, beep, and snooze.
- Notification channels are fire-and-forget: Sentinel never waits for a siren, phone or mail server to answer, so a dead channel cannot hold up the others, your automations or the evaluation of sensors.
- State changes are evaluated in the order they happen, so a door opened and closed at once never leaves a stuck event.
- Restart-safe. `unavailable`/`unknown` means "no data", there is a grace period after start, and no duplicate events.
- UI in English and Polish. Integration strings ship in 29 languages.

## Requirements

- Home Assistant 2026.4 or newer.
- Optional: the Home Assistant Companion app for push, and `email_notifier` for email.

## Installation

### HACS (custom repository)

1. In HACS, open **⋮ → Custom repositories**. Add `https://github.com/muchasty/lumico-sentinel` with the category **Integration**.
2. Install **LUMICO Sentinel** and restart Home Assistant.
3. Go to **Settings → Devices & services → Add integration → LUMICO Sentinel**.

### Manual

Copy `custom_components/lumico_sentinel` into your `config/custom_components/` folder, then restart Home Assistant.

After installing or updating, do a full restart and hard-refresh the browser (Ctrl+F5) so the new cards load.

## Using it from automations

```yaml
action: lumico_sentinel.raise
data:
  key: treatment_plant_pump
  severity: warning
  title: Treatment plant pump
  message: Pumping takes longer than 7 min
```

```yaml
action: lumico_sentinel.clear
data:
  key: treatment_plant_pump
```

If you create an item of type **automation** with the same key in the panel, its name, icon, severity and channels are used. Otherwise the event is created on the fly.

An optional `tap_action` sets what a tap on the event does: `more-info` (with `entity`), `navigate` (with a `navigation_path` starting with `/`), `url` (with a `url_path` that is a relative path, `http://` or `https://`) or `none`.

Other services: `lumico_sentinel.ack`, `lumico_sentinel.unack` and `lumico_sentinel.sirens_off`.

## Sirens

Sentinel makes sure that sirens it turns on go quiet again:

1. Sirens that support a duration get it with the turn-on command, so the device stops on its own even if Home Assistant is down.
2. A timer turns them off after the configured time (10 to 180 seconds).
3. Acknowledging or clearing the event turns them off earlier.
4. While a siren still reports `on` after a turn-off, the command is repeated every 10 seconds for up to 2 minutes.
5. After a restart, sirens whose time has passed are turned off as soon as their integration is back.
6. **Silence all sirens**: a button in the cards (shown while a siren is on), in the pop-up and in the panel, and the service `lumico_sentinel.sirens_off`. It turns off every siren in Home Assistant, not only Sentinel's, with the same retries. Events stay on the list.

A siren that no longer receives any command can only be stopped by itself (step 1) or by cutting its power, so prefer sirens that support a duration.

## Development

```bash
pip install -r requirements_test.txt
pytest -q tests
python tools/build_translations.py   # regenerate translations/*.json
```

## License

See [LICENSE](LICENSE). The bundled Inter font (`frontend/Inter-var.woff2`) is licensed under the SIL Open Font License 1.1 (see `frontend/Inter-LICENSE.txt`).
