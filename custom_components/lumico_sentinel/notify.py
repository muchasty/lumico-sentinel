"""Notifications: push (Companion app), e-mail, sirens and a daily digest.

Rules live in the integration options (edited in the panel):
  notify: {<severity>: {"push": [notify service names], "critical": bool,
                        "email": bool, "sirens": [siren entity ids], "siren_seconds": int (10-180)}}
  email:  {"account": "<notify entity used by email_notifier>", "recipients": "a@b, c@d"}
  digest: {"enabled": bool, "time": "HH:MM", "push": [...], "email": bool}

A notification goes out when an event becomes active (new or re-raised) and when
its severity rises while active. Pushes carry no action buttons: events are
acknowledged only in the browser or the app (Tomasz's decision, 2026-12-05).
Acknowledging or clearing the event removes the push notification from every
phone it was sent to and turns its sirens off.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_change

from .const import SEVERITY_RANK, SIREN_SECONDS_DEFAULT, SIREN_SECONDS_MAX, SIREN_SECONDS_MIN


def siren_seconds(value: Any) -> int:
    """Siren duration from a rule: default when missing, always within the limit.

    There is no "until acknowledged" setting: a siren must stop on its own.
    """
    if value is None:
        return SIREN_SECONDS_DEFAULT
    try:
        seconds = int(value)
    except (TypeError, ValueError):
        return SIREN_SECONDS_DEFAULT
    return max(SIREN_SECONDS_MIN, min(SIREN_SECONDS_MAX, seconds))

if TYPE_CHECKING:
    from .manager import SentinelManager

_LOGGER = logging.getLogger(__name__)

TAG_PREFIX = "lumico_sentinel_"
# SirenEntityFeature.DURATION (not imported, to keep "siren" out of the manifest)
SIREN_FEATURE_DURATION = 16
SEVERITY_ORDER = ("alarm", "warning", "info", "reminder")

TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "ack": "Acknowledge",
        "sev_alarm": "Alarm", "sev_warning": "Warning", "sev_info": "Information", "sev_reminder": "Reminder",
        "digest_title": "LUMICO Sentinel: daily summary",
        "digest_footer": "Acknowledge events in Home Assistant (LUMICO Sentinel panel or dashboard).",
        "since": "since {when}",
        "acked_note": "acknowledged, still active",
        "digest_count": "Active events: {n}",
        "test_title": "LUMICO Sentinel: test",
        "test_message": "Test notification for: {sev}",
        "m_battery_low": "Battery {level}%",
        "m_battery_low_binary": "Low battery",
        "m_no_contact": "No contact for over {minutes} min",
        "m_safety_moisture": "Water detected",
        "m_safety_smoke": "Smoke detected",
        "m_safety_gas": "Gas detected",
        "m_safety_carbon_monoxide": "Carbon monoxide detected",
        "m_detection_above": "{state} · above {value}",
        "m_detection_below": "{state} · below {value}",
        "m_detection_equals": "State: {state}",
        "m_maintenance_due": "Due {due}",
    },
    "pl": {
        "ack": "Przyjmuję",
        "sev_alarm": "Alarm", "sev_warning": "Ostrzeżenie", "sev_info": "Informacja", "sev_reminder": "Przypomnienie",
        "digest_title": "LUMICO Sentinel: podsumowanie dnia",
        "digest_footer": "Zdarzenia potwierdzasz w Home Assistant (panel LUMICO Sentinel lub dashboard).",
        "since": "od {when}",
        "acked_note": "potwierdzone, nadal aktywne",
        "digest_count": "Aktywne zdarzenia: {n}",
        "test_title": "LUMICO Sentinel: test",
        "test_message": "Powiadomienie testowe dla: {sev}",
        "m_battery_low": "Bateria {level}%",
        "m_battery_low_binary": "Słaba bateria",
        "m_no_contact": "Brak kontaktu ponad {minutes} min",
        "m_safety_moisture": "Wykryto wodę",
        "m_safety_smoke": "Wykryto dym",
        "m_safety_gas": "Wykryto gaz",
        "m_safety_carbon_monoxide": "Wykryto czad",
        "m_detection_above": "{state} · powyżej {value}",
        "m_detection_below": "{state} · poniżej {value}",
        "m_detection_equals": "Stan: {state}",
        "m_maintenance_due": "Termin {due}",
    },
}


class Notifier:
    def __init__(self, manager: "SentinelManager") -> None:
        self.manager = manager
        self.hass: HomeAssistant = manager.hass
        self._severity: dict[str, str] = {}        # active key -> severity
        self._sent: dict[int, dict[str, Any]] = {}  # event id -> {"push": [...], "sirens": [...]}
        self._unsubs: list = []
        self._digest_unsub = None

    # ------------------------------------------------------------ lifecycle
    async def async_start(self, active_events: list[dict[str, Any]]) -> None:
        self._severity = {e["key"]: e["severity"] for e in active_events if e.get("active")}
        self.async_reschedule()

    def async_stop(self) -> None:
        while self._unsubs:
            self._unsubs.pop()()
        if self._digest_unsub:
            self._digest_unsub()
            self._digest_unsub = None

    @callback
    def async_reschedule(self) -> None:
        if self._digest_unsub:
            self._digest_unsub()
            self._digest_unsub = None
        digest = self.manager.options.get("digest") or {}
        if not digest.get("enabled"):
            return
        try:
            hh, mm = (int(x) for x in str(digest.get("time") or "09:00").split(":"))
        except ValueError:
            hh, mm = 9, 0
        self._digest_unsub = async_track_time_change(
            self.hass, self._send_digest, hour=hh, minute=mm, second=0
        )

    # ------------------------------------------------------------ texts
    def _t(self, key: str, **params: Any) -> str:
        lang = (self.hass.config.language or "en").split("-")[0]
        text = TEXTS.get(lang, TEXTS["en"]).get(key) or TEXTS["en"].get(key, key)
        for k, v in params.items():
            text = text.replace("{" + k + "}", str(v))
        return text

    def _user_text(self, value: Any) -> str:
        if value is None:
            return ""
        if isinstance(value, str):
            return value
        lang = (self.hass.config.language or "en")
        return value.get(lang) or value.get(lang.split("-")[0]) or value.get("en") or next(iter(value.values()), "")

    def texts_for(self, event: dict[str, Any]) -> tuple[str, str]:
        title = self._user_text(event.get("title")) or event.get("key", "")
        message = self._user_text(event.get("message"))
        if not message and event.get("msg_key"):
            params = dict(event.get("params") or {})
            if event["msg_key"] == "maintenance_due" and params.get("due"):
                d = str(params["due"])[:10].split("-")
                params["due"] = f"{d[2]}.{d[1]}.{d[0]}" if len(d) == 3 else params["due"]
            message = self._t(f"m_{event['msg_key']}", **params)
        return title, message

    # ------------------------------------------------------------ rules
    def _rule(self, severity: str) -> dict[str, Any]:
        return (self.manager.options.get("notify") or {}).get(severity) or {}

    def channels(self, event: dict[str, Any]) -> dict[str, bool]:
        """Which channels an event may use: the item's choice (if any) limits the severity rule."""
        item = self.manager.item_for_key(event["key"])
        pref = (item or {}).get("notify", "default")
        if pref == "off":
            return {"push": False, "email": False, "sirens": False}
        if isinstance(pref, dict):
            return {k: bool(pref.get(k, True)) for k in ("push", "email", "sirens")}
        return {"push": True, "email": True, "sirens": True}

    def _muted(self, event: dict[str, Any]) -> bool:
        return not any(self.channels(event).values())

    # ------------------------------------------------------------ hooks from the manager
    async def async_on_raised(self, event: dict[str, Any]) -> None:
        key, sev = event["key"], event["severity"]
        prev = self._severity.get(key)
        self._severity[key] = sev
        if prev is not None and SEVERITY_RANK.get(sev, 0) <= SEVERITY_RANK.get(prev, 0):
            return  # repeat of an active event, no escalation
        if self._muted(event):
            return
        await self._send_event(event)

    async def async_on_ended(self, event: dict[str, Any] | None) -> None:
        """Acknowledged or cleared: withdraw pushes and stop sirens."""
        if not event:
            return
        if event.get("cleared_at") is not None:
            self._severity.pop(event["key"], None)
        if event.get("cleared_at") is None and event.get("acked_at") is None:
            return
        sent = self._sent.pop(event["id"], None)
        if not sent:
            return
        tag = f"{TAG_PREFIX}{event['id']}"
        for svc in sent.get("push", []):
            await self._call_notify(svc, {"message": "clear_notification", "data": {"tag": tag}})
        if sent.get("sirens"):
            await self._sirens_off(sent["sirens"])

    # ------------------------------------------------------------ sending
    async def _send_event(self, event: dict[str, Any]) -> None:
        rule = self._rule(event["severity"])
        ch = self.channels(event)
        title, message = self.texts_for(event)
        sent: dict[str, Any] = {"push": [], "sirens": []}
        push_targets = self._targets(rule.get("push")) if ch["push"] else []
        if push_targets:
            data = self._push_data(event, bool(rule.get("critical")))
            for svc in push_targets:
                if await self._call_notify(svc, {"title": title, "message": message or title, "data": data}):
                    sent["push"].append(svc)
        if rule.get("email") and ch["email"]:
            await self._send_email(f"{self._t('sev_' + event['severity'])}: {title}", message or title)
        sirens = [e for e in rule.get("sirens") or [] if self.hass.states.get(e)] if ch["sirens"] else []
        if sirens:
            await self._sirens_on(sirens, siren_seconds(rule.get("siren_seconds")))
            sent["sirens"] = sirens
        if sent["push"] or sent["sirens"]:
            self._sent[event["id"]] = sent

    def _targets(self, services) -> list[str]:
        """Phones from a rule that exist and are not switched off in the panel."""
        off = set(self.manager.options.get("push_off") or [])
        return [s for s in services or [] if s not in off and self.hass.services.has_service("notify", s)]

    def _push_data(self, event: dict[str, Any], critical: bool) -> dict[str, Any]:
        data: dict[str, Any] = {
            "tag": f"{TAG_PREFIX}{event['id']}",
            "group": "lumico_sentinel",
        }
        if critical:
            # Android: alarm stream plays even in silent/DND mode; iOS: critical alert.
            data.update({"ttl": 0, "priority": "high", "channel": "alarm_stream"})
            data["push"] = {"interruption-level": "critical",
                            "sound": {"name": "default", "critical": 1, "volume": 1.0}}
        return data

    async def _call_notify(self, service: str, data: dict[str, Any]) -> bool:
        try:
            await self.hass.services.async_call("notify", service, data, blocking=True)
            return True
        except Exception as err:  # noqa: BLE001 — a broken phone must not stop the others
            _LOGGER.warning("LUMICO Sentinel: notify.%s failed: %s", service, err)
            return False

    async def _send_email(self, title: str, message: str, html: str | None = None) -> bool:
        cfg = self.manager.options.get("email") or {}
        account, recipients = cfg.get("account"), (cfg.get("recipients") or "").strip()
        if not account or not recipients:
            return False
        try:
            if self.hass.services.has_service("email_notifier", "send"):
                await self.hass.services.async_call(
                    "email_notifier", "send",
                    {"account": account, "recipients": recipients, "title": title, "message": message,
                     **({"html": html} if html else {})},
                    blocking=True,
                )
            else:
                await self.hass.services.async_call(
                    "notify", "send_message", {"entity_id": account, "title": title, "message": message},
                    blocking=True,
                )
            return True
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("LUMICO Sentinel: e-mail failed: %s", err)
            return False

    async def _sirens_on(self, sirens: list[str], seconds: int) -> None:
        """Turns sirens on for a limited time; they always stop on their own.

        Sirens that support a duration also get it, so they stop even if
        Home Assistant restarts before the timer below runs.
        """
        seconds = siren_seconds(seconds)
        with_duration = [
            e for e in sirens
            if (st := self.hass.states.get(e)) is not None
            and int(st.attributes.get("supported_features") or 0) & SIREN_FEATURE_DURATION
        ]
        plain = [e for e in sirens if e not in with_duration]
        try:
            if with_duration:
                await self.hass.services.async_call(
                    "siren", "turn_on", {"entity_id": with_duration, "duration": seconds}, blocking=True
                )
            if plain:
                await self.hass.services.async_call("siren", "turn_on", {"entity_id": plain}, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("LUMICO Sentinel: sirens failed: %s", err)

        async def _off(_now) -> None:
            await self._sirens_off(sirens)

        async_call_later(self.hass, seconds, _off)

    async def _sirens_off(self, sirens: list[str]) -> None:
        try:
            await self.hass.services.async_call("siren", "turn_off", {"entity_id": sirens}, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("LUMICO Sentinel: sirens off failed: %s", err)

    # ------------------------------------------------------------ test + digest
    async def async_test(self, severity: str) -> dict[str, Any]:
        rule = self._rule(severity)
        sev = self._t(f"sev_{severity}")
        title, message = self._t("test_title"), self._t("test_message", sev=sev)
        result = {"push": [], "email": False}
        data = {"tag": f"{TAG_PREFIX}test"}
        if rule.get("critical"):
            data.update(self._push_data({"id": "test", "no_ack": True}, True))
        for svc in self._targets(rule.get("push")):
            if await self._call_notify(
                svc, {"title": title, "message": message, "data": data}
            ):
                result["push"].append(svc)
        if rule.get("email"):
            result["email"] = await self._send_email(title, message)
        return result  # sirens are never part of a test

    def digest_html(self, events: list[dict[str, Any]]) -> str:
        """Daily summary as an HTML e-mail in the Sentinel style (dark card, severity dots)."""
        from html import escape
        from homeassistant.util import dt as dt_util

        opts = self.manager.options
        colors = {
            "alarm": opts.get("color_alarm", "#FA3C3C"), "warning": opts.get("color_warning", "#F0A028"),
            "info": opts.get("color_info", "#3D8BFA"), "reminder": opts.get("color_reminder", "#2EBD6B"),
        }

        def when(iso: str | None) -> str:
            if not iso:
                return ""
            d = dt_util.as_local(dt_util.parse_datetime(iso))
            return d.strftime("%d.%m.%Y %H:%M")

        font = "Inter,-apple-system,Segoe UI,Roboto,Arial,sans-serif"
        rows = []
        for sev in SEVERITY_ORDER:
            group = [e for e in events if e["severity"] == sev]
            if not group:
                continue
            c = colors[sev]
            rows.append(
                f'<tr><td style="padding:18px 0 6px;font:600 11px {font};letter-spacing:.08em;text-transform:uppercase;color:#8C8C8C">'
                f'<span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:{c};margin-right:8px"></span>'
                f'{escape(self._t("sev_" + sev))} · {len(group)}</td></tr>'
            )
            for e in group:
                title, message = self.texts_for(e)
                meta = [self._t("since", when=when(e.get("raised_at")))]
                if (e.get("count") or 1) > 1:
                    meta.append(f'×{e["count"]}')
                if e.get("acked"):
                    meta.append(self._t("acked_note"))
                rows.append(
                    f'<tr><td style="padding:8px 0;border-top:1px solid #2A2A2A">'
                    f'<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>'
                    f'<td width="14" valign="top" style="padding-top:6px"><span style="display:block;width:10px;height:10px;border-radius:3px;background:{c}"></span></td>'
                    f'<td style="padding-left:10px">'
                    f'<div style="font:600 15px {font};color:#EDEDED">{escape(title)}</div>'
                    + (f'<div style="font:400 13px {font};color:#A8A8A8;padding-top:2px">{escape(message)}</div>' if message else "")
                    + f'<div style="font:400 12px {font};color:#8C8C8C;padding-top:2px">{escape(" · ".join(meta))}</div>'
                    f'</td></tr></table></td></tr>'
                )
        today = dt_util.now().strftime("%d.%m.%Y")
        return (
            f'<!DOCTYPE html><html><body style="margin:0;padding:0;background:#111111">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#111111"><tr><td align="center" style="padding:24px 12px">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#1C1C1C;border-radius:20px">'
            f'<tr><td style="padding:24px 24px 8px">'
            f'<div style="font:650 20px {font};color:#EDEDED;letter-spacing:-.01em">{escape(self._t("digest_title"))}</div>'
            f'<div style="font:400 13px {font};color:#A8A8A8;padding-top:4px">{today} · {escape(self._t("digest_count", n=len(events)))}</div>'
            f'</td></tr>'
            f'<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">{"".join(rows)}</table></td></tr>'
            f'<tr><td style="padding:16px 24px 24px;font:400 12px {font};color:#8C8C8C;border-top:1px solid #2A2A2A">{escape(self._t("digest_footer"))}</td></tr>'
            f'</table></td></tr></table></body></html>'
        )

    async def _send_digest(self, _now=None) -> None:
        digest = self.manager.options.get("digest") or {}
        events = await self.hass.async_add_executor_job(self.manager.store.list_open)
        if not events:
            return
        lines = []
        for sev in SEVERITY_ORDER:
            group = [e for e in events if e["severity"] == sev]
            if not group:
                continue
            lines.append(f"{self._t('sev_' + sev)}:")
            for e in group:
                title, message = self.texts_for(e)
                lines.append(f"  • {title}" + (f" — {message}" if message else ""))
            lines.append("")
        body = f"{self._t('digest_count', n=len(events))}\n\n" + "\n".join(lines).rstrip()
        title = self._t("digest_title")
        if digest.get("email"):
            await self._send_email(title, body, html=self.digest_html(events))
        for svc in self._targets(digest.get("push")):
            await self._call_notify(svc, {"title": title, "message": body, "data": {"tag": f"{TAG_PREFIX}digest"}})
