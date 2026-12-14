/*
 * LUMICO Sentinel — Lovelace cards (styles 1:1 with the design canvas mockups)
 *   custom:lumico-sentinel-list-card    full event list with archive   (mockup: Main)
 *   custom:lumico-sentinel-widget-card  top-priority widget            (mockup: Widget)
 * Dialogs: confirm with slide + 5 s undo (mockup: Potwierdzenie), restore (mockup: Przywracanie).
 * Loaded automatically by the lumico_sentinel integration (no manual resource).
 */

const VERSION = "0.12.1";
const WS = "lumico_sentinel";
/* Sirens always stop on their own (no "until acknowledged"): 10–180 s, same limits as const.py */
const SIREN_MIN = 10, SIREN_MAX = 180, SIREN_DEFAULT = 180;
const clampSiren = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(SIREN_MAX, Math.max(SIREN_MIN, n)) : SIREN_DEFAULT;
};
const BASE_URL = new URL(".", import.meta.url).href;

/* ------------------------------------------------------------------ font */
(function loadFont() {
  if (document.getElementById("lumico-sentinel-font")) return;
  const st = document.createElement("style");
  st.id = "lumico-sentinel-font";
  st.textContent = `@font-face{font-family:"LS Inter";src:url("${BASE_URL}Inter-var.woff2") format("woff2");font-weight:400 700;font-style:normal;font-display:swap}`;
  document.head.appendChild(st);
})();
const FONT = `'LS Inter', Inter, system-ui, sans-serif`;  // single quotes: FONT is also used inside style="..." attributes

/* ------------------------------------------------------------------ i18n */
const I18N = {
  en: {
    title: "Sentinel",
    summary: "{new} new · {active} active",
    tab_active: "Active",
    tab_all: "All",
    filter: "Filter",
    archive: "Archive",
    load_more: "Load more",
    ack_btn: "Acknowledge",
    still_active: "still active",
    sirens_off_n: "Silence sirens ({n})",
    sirens_off_all: "Silence all sirens",
    sirens_off_busy: "Silencing sirens…",
    sirens_off_failed: "Could not silence the sirens. Try again.",
    sirens_off_done: "Sent to sirens: {n}",
    sirens_off_none: "No sirens in Home Assistant",
    sirens_off_hint: "Turns off every siren in Home Assistant and repeats it for 2 minutes. Events stay on the list.",
    all_good: "All good",
    all_acked: "All acknowledged",
    n_still_active: "{n} still active",
    no_tasks: "No active tasks",
    no_events: "No active events",
    prio_alarm: "High priority",
    prio_warning: "Medium priority",
    prio_info: "Low priority",
    prio_reminder: "Reminder",
    next: "next: {title}",
    go_to_list: "Go to list",
    slide_ack: "slide to acknowledge",
    slide_done: "slide to mark as done",
    slide_hide: "slide to hide",
    slide_aria: "Slide to confirm",
    done_ack: "Acknowledged",
    done_maint: "Done",
    done_hide: "Hidden",
    open_btn: "Open",
    cancel: "Cancel",
    back_s: "Back to list · {s} s",
    close: "Close",
    restore: "Restore to active",
    undo: "Undo confirmation",
    already_acked: "Already acknowledged",
    occurred: "Occurred: {when}",
    occurred_n: "Occurred: {when} · ×{n}",
    last: "Last occurrence: {when}",
    cleared: "Cleared: {when}",
    acked: "Acknowledged: {when}",
    acked_by: "Acknowledged: {when} · {user}",
    archived: "archived",
    t_safety: "Safety",
    t_detection: "Sensor state",
    t_offline: "Connectivity",
    t_battery: "Battery",
    t_maintenance: "Maintenance",
    t_custom: "Custom",
    not_loaded: "LUMICO Sentinel is not loaded",
    settings: "Settings",
    f_title: "Title (optional)",
    f_default_view: "Start view",
    f_archive_page: "Archive items loaded at once",
    f_list_path: "View with the event list",
    f_hide_when_empty: "Hide when there are no events",
    f_popup_timeout: "Close the list after (s without a touch, 0 = never)",
    f_severities: "Show pop-up for",
    f_wake_screen: "Wake the screen (Fully Kiosk)",
    f_sound: "Sound",
    f_snooze_minutes: "“Later” hides it for (min)",
    pop_card: "LUMICO Sentinel — alarm pop-up (invisible outside edit mode)",
    pop_more: "+{n} more waiting",
    pop_later: "Later ({m} min)",
    m_battery_low: "Battery {level}%",
    m_battery_low_binary: "Low battery",
    m_no_contact: "No contact for over {minutes} min",
    m_safety_moisture: "Water detected",
    m_safety_smoke: "Smoke detected",
    m_safety_gas: "Gas detected",
    m_safety_carbon_monoxide: "Carbon monoxide detected",
    p_title: "LUMICO Sentinel",
    p_items: "Supervised items",
    p_items_n: "{n} items",
    p_add: "Add item",
    p_empty: "No items yet. Add the first one.",
    p_matched: "{n} entities",
    p_active_ev: "{n} active",
    p_disabled: "inactive",
    p_soon: "soon",
    s_title: "Settings",
    s_sub: "Global settings for all cards",
    s_colors: "Severity colors",
    s_alarm: "Alarm",
    s_warning: "Warning",
    s_info: "Information",
    s_reminder: "Reminder",
    n_title: "Notifications",
    n_sub: "Phones and e-mail by severity",
    n_devices: "Devices",
    n_no_phones: "No phones with the Home Assistant app.",
    n_none: "no notifications",
    n_off: "notifications off",
    n_on_short: "On",
    n_off_short: "Off",
    n_by_sev: "By severity",
    n_critical: "Priority (sound when silenced)",
    n_email: "E-mail",
    n_siren: "Siren",
    n_siren_s: "Siren for (s, 10–180)",
    n_test: "Send test",
    n_test_done: "Sent to: {list}",
    n_test_none: "nobody (no device or e-mail selected)",
    n_recipients: "Recipients (comma-separated)",
    n_digest: "Daily summary",
    n_digest_on: "Send",
    n_digest_d: "Once a day, a list of active events — only when there is something on it.",
    k_notify: "Notifications",
    k_notify_default: "By severity settings",
    k_notify_off: "Off for this item",
    k_channels: "Notification channels",
    ch_phones: "Phones",
    ch_email: "E-mail",
    ch_sirens: "Sirens",
    ch_phones_n: "phones: {n}",
    ch_sirens_n: "sirens: {n}",
    ch_now: "Now: {list}.",
    ch_none: "No notifications are sent.",
    ch_missing: "{list}: not set for “{sev}” — set it up in the Notifications section",
    k_count_unknown: "Count the “unknown” state as lost contact",
    k_count_unknown_d: "For integrations that report a lost device as unknown instead of unavailable (e.g. SolarEdge).",
    s_default: "default",
    s_look: "Card appearance",
    s_theme: "Theme",
    s_dark: "Dark",
    s_light: "Light",
    s_relief: "Card relief",
    s_relief_none: "none",
    s_relief_in: "inset",
    s_relief_out: "raised",
    s_tint: "Widget tint",
    s_border_sec: "Card border",
    s_border: "Border",
    s_border_none: "None",
    s_border_on: "On",
    s_border_w: "Width",
    s_border_c: "Border color",
    s_border_a: "Border opacity",
    s_behavior: "Behavior",
    s_grace: "Ignore lost contact after HA start",
    s_retention: "Keep archive",
    s_days: "{n} days",
    s_min: "{n} min",
    s_note: "Changes are visible on all dashboards right away.",
    s_reset: "Restore defaults",
    k_new: "New supervised item",
    k_edit: "Edit item",
    k_step1: "Step 1 of 2 · type",
    k_step2: "Step 2 of 2 · {type}",
    k_what: "What should be supervised?",
    ty_battery: "Battery",
    ty_battery_d: "Low battery level of devices",
    ty_offline: "Connectivity",
    ty_offline_d: "A device stopped responding",
    ty_safety: "Safety",
    ty_safety_d: "Water, smoke, gas and CO detectors (auto)",
    ty_detection: "Sensor state",
    ty_detection_d: "Value or state out of range",
    ty_maintenance: "Maintenance",
    ty_maintenance_d: "Recurring task to do",
    nm_battery: "Low battery",
    nm_offline: "No connection",
    nm_safety: "Safety detectors",
    nm_detection: "Sensor state",
    nm_maintenance: "New task",
    nm_automation: "Automation event",
    ty_automation: "From automation",
    ty_automation_d: "Events raised by your automations",
    k_key: "Key",
    k_key_d: "Used in the automation to raise and clear the event.",
    k_snippet: "Use in an automation",
    k_copy: "Copy key",
    k_how_raise: "Raise: Add action → LUMICO Sentinel → Raise event → Key:",
    k_how_clear: "Clear: Add action → LUMICO Sentinel → Event cleared → Key:",
    k_copied: "Copied",
    k_used_by: "Used by",
    k_used_none: "No automation uses this key yet.",
    p_key: "key: {k}",
    p_autos: "automations: {n}",
    p_last: "last: {d}",
    k_name: "Name",
    k_icon: "Icon",
    k_sev: "Severity",
    sev_info: "Info",
    sev_reminder: "Reminder",
    sev_warning: "Warning",
    sev_alarm: "Alarm",
    k_entities: "Entities",
    k_bat_auto: "All batteries (auto)",
    k_bat_sel: "Selected entities…",
    k_threshold: "Threshold %",
    k_skip_mobile: "Skip phones and tablets (Companion app)",
    k_exclude: "Excluded entities",
    k_after_min: "After (min)",
    k_classes: "Detectors",
    dc_moisture: "Water",
    dc_smoke: "Smoke",
    dc_gas: "Gas",
    dc_carbon_monoxide: "CO",
    k_contact: "No contact after (min, 0 = off)",
    k_tap: "On event click",
    tap_more: "Show entity details",
    tap_nav: "Go to view…",
    tap_none: "Nothing",
    k_nav_path: "View path",
    k_enabled: "Active",
    k_back: "Back",
    k_create: "Create",
    k_save: "Save",
    k_delete: "Delete",
    k_delete_q: "Delete for sure?",
    k_search: "Search entities…",
    k_entity: "Entity",
    k_cond: "Condition",
    cond_above: "above",
    cond_below: "below",
    cond_equals: "equals (state)",
    k_value: "Value",
    k_for: "For (min)",
    k_window: "Only between",
    k_from: "from",
    k_to: "to",
    k_mode: "Mode",
    mode_from_done: "From completion",
    mode_fixed: "Fixed rhythm",
    help_from_done: "Next due date counted from the day the task is confirmed as done.",
    help_fixed: "Due dates follow the calendar from the start date, regardless of completion.",
    k_every: "Every",
    k_unit: "Unit",
    k_start: "Start date",
    next_due: "next due: {d}",
    first_due: "first due: {d}",
    m_detection_above: "{state} · above {value}",
    m_detection_below: "{state} · below {value}",
    m_detection_equals: "State: {state}",
    m_maintenance_due: "due {due}",
    k_err: "Could not save: {msg}",
    k_no_ack: "No acknowledgement needed",
    k_no_ack_d: "Shown while the state lasts, disappears without a trace when it ends. You can also hide it by hand; it comes back if it occurs again.",
    k_now: "Now: {s}",
    p_no_ack: "no acknowledgement",
  },
  pl: {
    title: "Sentinel",
    summary: "{new} nowe · {active} aktywne",
    tab_active: "Aktywne",
    tab_all: "Wszystkie",
    filter: "Filtr",
    archive: "Archiwum",
    load_more: "Wczytaj więcej",
    ack_btn: "Przyjmuję",
    still_active: "nadal aktywne",
    sirens_off_n: "Wyłącz syreny ({n})",
    sirens_off_all: "Wyłącz wszystkie syreny",
    sirens_off_busy: "Wyłączam syreny…",
    sirens_off_failed: "Nie udało się wyłączyć syren. Spróbuj ponownie.",
    sirens_off_done: "Wysłano do syren: {n}",
    sirens_off_none: "Brak syren w Home Assistant",
    sirens_off_hint: "Wyłącza wszystkie syreny w Home Assistant i ponawia to przez 2 minuty. Zdarzenia zostają na liście.",
    all_good: "Wszystko w porządku",
    all_acked: "Wszystko potwierdzone",
    n_still_active: "nadal aktywne: {n}",
    no_tasks: "Brak aktywnych zadań",
    no_events: "Brak aktywnych zdarzeń",
    prio_alarm: "Priorytet wysoki",
    prio_warning: "Priorytet średni",
    prio_info: "Priorytet niski",
    prio_reminder: "Przypomnienie",
    next: "następne: {title}",
    go_to_list: "Przejdź do listy",
    slide_ack: "przesuń, aby przyjąć do wiadomości",
    slide_done: "przesuń, aby oznaczyć jako wykonane",
    slide_hide: "przesuń, aby ukryć",
    slide_aria: "Przesuń, aby potwierdzić",
    done_ack: "Przyjęto",
    done_maint: "Wykonano",
    done_hide: "Ukryto",
    open_btn: "Otwórz",
    cancel: "Anuluj",
    back_s: "Wróć do listy · {s} s",
    close: "Zamknij",
    restore: "Przywróć do aktywnych",
    undo: "Cofnij potwierdzenie",
    already_acked: "Już potwierdzone",
    occurred: "Wystąpiło: {when}",
    occurred_n: "Wystąpiło: {when} · ×{n}",
    last: "Ostatnie wystąpienie: {when}",
    cleared: "Ustąpiło: {when}",
    acked: "Potwierdzono: {when}",
    acked_by: "Potwierdzono: {when} · {user}",
    archived: "archiwum",
    t_safety: "Bezpieczeństwo",
    t_detection: "Stan czujnika",
    t_offline: "Łączność",
    t_battery: "Bateria",
    t_maintenance: "Konserwacja",
    t_custom: "Własne",
    not_loaded: "LUMICO Sentinel nie jest załadowany",
    settings: "Ustawienia",
    f_title: "Tytuł (opcjonalnie)",
    f_default_view: "Widok startowy",
    f_archive_page: "Liczba pozycji archiwum wczytywana naraz",
    f_list_path: "Widok z listą zdarzeń",
    f_hide_when_empty: "Ukryj, gdy brak zdarzeń",
    f_popup_timeout: "Zamknij listę po (s bez dotknięcia, 0 = nigdy)",
    f_severities: "Pokazuj pop-up dla",
    f_wake_screen: "Wybudzaj ekran (Fully Kiosk)",
    f_sound: "Dźwięk",
    f_snooze_minutes: "„Później” ukrywa na (min)",
    pop_card: "LUMICO Sentinel — pop-up alarmowy (niewidoczny poza edycją)",
    pop_more: "+{n} kolejne czekają",
    pop_later: "Później ({m} min)",
    m_battery_low: "Bateria {level}%",
    m_battery_low_binary: "Słaba bateria",
    m_no_contact: "Brak kontaktu ponad {minutes} min",
    m_safety_moisture: "Wykryto wodę",
    m_safety_smoke: "Wykryto dym",
    m_safety_gas: "Wykryto gaz",
    m_safety_carbon_monoxide: "Wykryto czad",
    p_title: "LUMICO Sentinel",
    p_items: "Elementy nadzoru",
    p_items_n: "Elementy: {n}",
    p_add: "Dodaj element",
    p_empty: "Brak elementów. Dodaj pierwszy.",
    p_matched: "encje: {n}",
    p_active_ev: "aktywne: {n}",
    p_disabled: "nieaktywny",
    p_soon: "wkrótce",
    s_title: "Ustawienia",
    s_sub: "Ustawienia globalne dla wszystkich kart",
    s_colors: "Kolory ważności",
    s_alarm: "Alarm",
    s_warning: "Ostrzeżenie",
    s_info: "Informacja",
    s_reminder: "Przypomnienie",
    n_title: "Powiadomienia",
    n_sub: "Telefony i e-mail według ważności",
    n_devices: "Urządzenia",
    n_no_phones: "Brak telefonów z aplikacją Home Assistant.",
    n_none: "bez powiadomień",
    n_off: "powiadomienia wyłączone",
    n_on_short: "Wł.",
    n_off_short: "Wył.",
    n_by_sev: "Według ważności",
    n_critical: "Priorytetowe (dźwięk mimo wyciszenia)",
    n_email: "E-mail",
    n_siren: "Syrena",
    n_siren_s: "Syrena przez (s, 10–180)",
    n_test: "Wyślij test",
    n_test_done: "Wysłano do: {list}",
    n_test_none: "nikogo (nie wybrano urządzeń ani e-maila)",
    n_recipients: "Odbiorcy (oddzieleni przecinkami)",
    n_digest: "Podsumowanie dnia",
    n_digest_on: "Wysyłaj",
    n_digest_d: "Raz dziennie lista aktywnych zdarzeń — tylko gdy coś na niej jest.",
    k_notify: "Powiadomienia",
    k_notify_default: "Według ustawień ważności",
    k_notify_off: "Wyłączone dla tego elementu",
    k_channels: "Kanały powiadomień",
    ch_phones: "Telefony",
    ch_email: "E-mail",
    ch_sirens: "Syreny",
    ch_phones_n: "telefony: {n}",
    ch_sirens_n: "syreny: {n}",
    ch_now: "Teraz: {list}.",
    ch_none: "Żadne powiadomienia nie są wysyłane.",
    ch_missing: "{list}: nie ustawiono dla ważności „{sev}” — ustaw w sekcji Powiadomienia",
    k_count_unknown: "Licz także stan „nieznany” jako brak kontaktu",
    k_count_unknown_d: "Dla integracji, które zgubione urządzenie zgłaszają jako nieznane zamiast niedostępne (np. SolarEdge).",
    s_default: "domyślne",
    s_look: "Wygląd kart",
    s_theme: "Motyw",
    s_dark: "Ciemny",
    s_light: "Jasny",
    s_relief: "Relief kart",
    s_relief_none: "brak",
    s_relief_in: "zagłębienie",
    s_relief_out: "wypukłość",
    s_tint: "Zabarwienie widgetu",
    s_border_sec: "Ramka kart",
    s_border: "Ramka",
    s_border_none: "Brak",
    s_border_on: "Włączona",
    s_border_w: "Grubość",
    s_border_c: "Kolor ramki",
    s_border_a: "Krycie ramki",
    s_behavior: "Działanie",
    s_grace: "Ignoruj brak kontaktu po starcie HA",
    s_retention: "Przechowuj archiwum",
    s_days: "{n} dni",
    s_min: "{n} min",
    s_note: "Zmiany od razu widoczne na wszystkich dashboardach.",
    s_reset: "Przywróć domyślne",
    k_new: "Nowy element nadzoru",
    k_edit: "Edycja elementu",
    k_step1: "Krok 1 z 2 · rodzaj",
    k_step2: "Krok 2 z 2 · {type}",
    k_what: "Co ma być nadzorowane?",
    ty_battery: "Bateria",
    ty_battery_d: "Niski poziom baterii urządzeń",
    ty_offline: "Łączność",
    ty_offline_d: "Urządzenie przestało odpowiadać",
    ty_safety: "Bezpieczeństwo",
    ty_safety_d: "Czujki zalania, dymu, gazu i czadu (auto)",
    ty_detection: "Stan czujnika",
    ty_detection_d: "Wartość lub stan poza normą",
    ty_maintenance: "Konserwacja",
    ty_maintenance_d: "Powtarzalne zadanie do wykonania",
    nm_battery: "Słaba bateria",
    nm_offline: "Brak łączności",
    nm_safety: "Czujki bezpieczeństwa",
    nm_detection: "Stan czujnika",
    nm_maintenance: "Nowe zadanie",
    nm_automation: "Zdarzenie z automatyzacji",
    ty_automation: "Z automatyzacji",
    ty_automation_d: "Zdarzenia zgłaszane przez Twoje automatyzacje",
    k_key: "Klucz",
    k_key_d: "Używany w automatyzacji do zgłaszania i zamykania zdarzenia.",
    k_snippet: "Użyj w automatyzacji",
    k_copy: "Kopiuj klucz",
    k_how_raise: "Zgłoszenie: Dodaj akcję → LUMICO Sentinel → Zgłoś zdarzenie → Klucz:",
    k_how_clear: "Zamknięcie: Dodaj akcję → LUMICO Sentinel → Zdarzenie ustąpiło → Klucz:",
    k_copied: "Skopiowano",
    k_used_by: "Używają",
    k_used_none: "Żadna automatyzacja jeszcze nie używa tego klucza.",
    p_key: "klucz: {k}",
    p_autos: "automatyzacje: {n}",
    p_last: "ostatnio: {d}",
    k_name: "Nazwa",
    k_icon: "Ikona",
    k_sev: "Ważność",
    sev_info: "Info",
    sev_reminder: "Przypomnienie",
    sev_warning: "Ostrzeżenie",
    sev_alarm: "Alarm",
    k_entities: "Encje",
    k_bat_auto: "Wszystkie baterie (auto)",
    k_bat_sel: "Wybrane encje…",
    k_threshold: "Próg %",
    k_skip_mobile: "Pomijaj telefony i tablety (aplikacja Companion)",
    k_exclude: "Wykluczone encje",
    k_after_min: "Po czasie (min)",
    k_classes: "Czujki",
    dc_moisture: "Zalanie",
    dc_smoke: "Dym",
    dc_gas: "Gaz",
    dc_carbon_monoxide: "Czad",
    k_contact: "Brak kontaktu po (min, 0 = wył.)",
    k_tap: "Po kliknięciu w zdarzenie",
    tap_more: "Pokaż szczegóły encji",
    tap_nav: "Przejdź do widoku…",
    tap_none: "Nic",
    k_nav_path: "Ścieżka widoku",
    k_enabled: "Aktywny",
    k_back: "Wstecz",
    k_create: "Utwórz",
    k_save: "Zapisz",
    k_delete: "Usuń",
    k_delete_q: "Na pewno usunąć?",
    k_search: "Szukaj encji…",
    k_entity: "Encja",
    k_cond: "Warunek",
    cond_above: "powyżej",
    cond_below: "poniżej",
    cond_equals: "równe (stan)",
    k_value: "Wartość",
    k_for: "Przez (min)",
    k_window: "Tylko w godzinach",
    k_from: "od",
    k_to: "do",
    k_mode: "Tryb",
    mode_from_done: "Od wykonania",
    mode_fixed: "Stały rytm",
    help_from_done: "Następny termin liczony od dnia potwierdzenia wykonania.",
    help_fixed: "Terminy według kalendarza od daty startowej, niezależnie od wykonania.",
    k_every: "Co",
    k_unit: "Jednostka",
    k_start: "Data startowa",
    next_due: "następny termin: {d}",
    first_due: "pierwszy termin: {d}",
    m_detection_above: "{state} · powyżej {value}",
    m_detection_below: "{state} · poniżej {value}",
    m_detection_equals: "Stan: {state}",
    m_maintenance_due: "termin {due}",
    k_err: "Nie udało się zapisać: {msg}",
    k_no_ack: "Nie wymaga potwierdzenia",
    k_no_ack_d: "Widoczne, dopóki trwa stan; po ustąpieniu znika bez śladu. Można je też ukryć ręcznie; wróci, jeśli wystąpi ponownie.",
    k_now: "Teraz: {s}",
    p_no_ack: "bez potwierdzania",
  },
};

function currentHass() {
  return document.querySelector("home-assistant")?.hass;
}
function langOf(hass) {
  return (hass && (hass.locale?.language || hass.language)) || "en";
}
function tr(hass, key, params) {
  const l = langOf(hass);
  const dict = I18N[l] || I18N[l.split("-")[0]] || I18N.en;
  let s = dict[key] ?? I18N.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
function userText(hass, v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  const l = langOf(hass);
  return v[l] ?? v[l.split("-")[0]] ?? v.en ?? Object.values(v)[0] ?? "";
}
const eventTitle = (hass, ev) => userText(hass, ev.title) || ev.msg_key || ev.key;
const UNIT_FORMS = {
  pl: { hr: ["godzina", "godziny", "godzin", "co godzinę"], dy: ["dzień", "dni", "dni", "codziennie"],
        wk: ["tydzień", "tygodnie", "tygodni", "co tydzień"], mo: ["miesiąc", "miesiące", "miesięcy", "co miesiąc"],
        yr: ["rok", "lata", "lat", "co rok"] },
  en: { hr: ["hour", "hours", "hours", "hourly"], dy: ["day", "days", "days", "daily"], wk: ["week", "weeks", "weeks", "weekly"],
        mo: ["month", "months", "months", "monthly"], yr: ["year", "years", "years", "yearly"] },
};
function unitForm(hass, n, unit) {
  const l = langOf(hass).split("-")[0];
  const f = (UNIT_FORMS[l] || UNIT_FORMS.en)[unit];
  const c = new Intl.PluralRules(l).select(n);
  return c === "one" ? f[0] : c === "few" ? f[1] : (l === "en" ? f[1] : f[2]);
}
function everyText(hass, n, unit) {
  const l = langOf(hass).split("-")[0];
  const f = (UNIT_FORMS[l] || UNIT_FORMS.en)[unit];
  if (Number(n) === 1) return f[3];
  return (l === "pl" ? "co " : "every ") + n + " " + unitForm(hass, Number(n), unit);
}
const fmtDate = (hass, iso) => new Date(iso).toLocaleDateString(langOf(hass), { day: "2-digit", month: "2-digit", year: "numeric" });
const eventMessage = (hass, ev) => {
  const own = userText(hass, ev.message);
  if (own || !ev.msg_key) return own;
  const p = ev.params || {};
  if (ev.msg_key === "maintenance_due") {
    return `${tr(hass, "m_maintenance_due", { due: fmtDate(hass, p.due) })} · ${everyText(hass, p.every, p.unit)}`;
  }
  return tr(hass, `m_${ev.msg_key}`, p);
};

/** Short time like the mockups: today → HH:MM, yesterday → word, older → DD.MM */
function shortTime(hass, iso) {
  if (!iso) return "";
  const d = new Date(iso), now = new Date(), lang = langOf(hass);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((day(now) - day(d)) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 1) return new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-1, "day");
  return d.toLocaleDateString(lang, { day: "2-digit", month: "2-digit" });
}
function absTime(hass, iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(langOf(hass), {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Starts the marquee on every `.mq` element whose text is cut off (after layout). */
function applyMarquee(root) {
  requestAnimationFrame(() => {
    root.querySelectorAll(".mq").forEach((el) => {
      if (el.firstElementChild?.classList.contains("mq-in")) return;
      const over = el.scrollWidth - el.clientWidth;
      if (over <= 2) return;
      const inner = document.createElement("span");
      inner.className = "mq-in";
      while (el.firstChild) inner.appendChild(el.firstChild);
      el.appendChild(inner);
      el.classList.add("mq-on");
      inner.style.setProperty("--mq-x", `-${over + 4}px`);
      // ~30 px/s while moving (the animation also pauses at both ends)
      inner.style.setProperty("--mq-t", `${Math.max(4, (over / 30) / 0.64 + 1).toFixed(1)}s`);
    });
  });
}

/* ----------------------------------------------------------------- theme */
/* Palettes copied from the mockups (dark / light). */
const THEME = {
  dark: {
    page: "#111111", card: "#1C1C1C", text: "#EDEDED", sub: "#A8A8A8", subWidget: "#C2C2C2", muted: "#8C8C8C",
    divider: "rgba(255,255,255,0.08)", rule: "#333333", track: "#2A2A2A", pill: "#2A2A2A",
    pillOn: "#EDEDED", pillOnFg: "#161616", widgetPill: "rgba(255,255,255,0.08)",
    info: "#6AAEF5", ok: "#4CC38A", okTile: "rgba(76,195,138,0.25)", archTile: "#5E5E5E",
    knob: "#EDEDED", knobFg: "#1C1C1C", scrim: "rgba(10,10,10,0.72)",
  },
  light: {
    page: "#EFEFEF", card: "#FFFFFF", text: "#161616", sub: "#5E5E5E", subWidget: "#5E5E5E", muted: "#707070",
    divider: "rgba(0,0,0,0.08)", rule: "#E0E0E0", track: "#F2F2F2", pill: "#F2F2F2",
    pillOn: "#161616", pillOnFg: "#FFFFFF", widgetPill: "rgba(0,0,0,0.05)",
    info: "#4A90E2", ok: "#2FA36B", okTile: "rgba(47,163,107,0.18)", archTile: "#BDBDBD",
    knob: "#161616", knobFg: "#FFFFFF", scrim: "rgba(207,207,207,0.72)",
  },
};
function theme(opts) {
  const t = { ...(THEME[opts.theme === "light" ? "light" : "dark"]) };
  t.alarm = opts.color_alarm || "#FA3C3C";
  t.warn = opts.color_warning || "#F0A028";
  if (opts.color_info) t.info = opts.color_info;
  t.rem = opts.color_reminder || "#2EBD6B";
  return t;
}
const rgbaOf = (h, a) => "rgba(" + [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",") + "," + a + ")";
function border(opts) {
  const w = Number(opts.border_width || 0);
  return w > 0 ? `${w}px solid ${rgbaOf(opts.border_color || "#4A4A4A", opts.border_opacity ?? 1)}` : "none";
}
/* Relief exactly as in the mockups: an overlay gradient image + shadows. */
function relief(opts) {
  const r = Number(opts.relief ?? -0.5);
  const k = Math.min(1, Math.abs(r)), f = (x) => (x * k).toFixed(3);
  if (r < 0) return {
    img: `linear-gradient(180deg, rgba(0,0,0,${f(0.26)}) 0%, rgba(0,0,0,0) 45%, rgba(255,255,255,${f(0.05)}) 100%)`,
    sh: `inset 0 2px 10px rgba(0,0,0,${f(0.5)}), inset 0 -1px 0 rgba(255,255,255,${f(0.07)})`,
  };
  if (r > 0) return {
    img: `linear-gradient(180deg, rgba(255,255,255,${f(0.09)}) 0%, rgba(255,255,255,0) 50%, rgba(0,0,0,${f(0.22)}) 100%)`,
    sh: `inset 0 1px 0 rgba(255,255,255,${f(0.14)}), inset 0 -2px 10px rgba(0,0,0,${f(0.35)}), 0 8px 18px rgba(0,0,0,${f(0.4)})`,
  };
  return { img: "none", sh: "0 0 0 transparent" };
}
function mixHex(fg, bg, a) {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const f = h(fg), b = h(bg);
  return "#" + f.map((v, i) => Math.round(v * a + b[i] * (1 - a)).toString(16).padStart(2, "0")).join("");
}
const sevColor = (t, sev) => (sev === "alarm" ? t.alarm : sev === "warning" ? t.warn : sev === "reminder" ? t.rem : t.info);
const DEFAULT_ICON = {
  safety: "mdi:alert-outline", detection: "mdi:alert-outline", offline: "mdi:wifi-off",
  battery: "mdi:battery-outline", maintenance: "mdi:wrench-outline", custom: "mdi:bell-outline",
};
const iconOf = (ev) => ev.icon || DEFAULT_ICON[ev.type] || "mdi:bell-outline";

/* Icons used by the mockups (stroke SVG). */
const SVG = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path>',
  check: '<path d="M20 6 9 17l-5-5"></path>',
  chevrons: '<path d="m6 17 5-5-5-5"></path><path d="m13 17 5-5-5-5"></path>',
  chevronDown: '<path d="m6 9 6 6 6-6"></path>',
  arrowRight: '<path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path>',
  undo: '<path d="M9 14 4 9l5-5"></path><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"></path>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle>',
};
const svg = (name, size, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name]}</svg>`;

const BLINK = "nzBlink 1.2s ease-in-out infinite";
const BASE_CSS = `
  :host { font-family: ${FONT}; }
  * { box-sizing: border-box; }
  a { color: inherit; text-decoration: none; }
  button { font-family: inherit; }
  ha-icon { display: flex; }
  @keyframes nzBlink {
    0%,100% { opacity: 1; filter: brightness(1.2); box-shadow: 0 0 0 6px color-mix(in srgb, var(--nz-glow) 35%, transparent), 0 0 18px color-mix(in srgb, var(--nz-glow) 55%, transparent); }
    50% { opacity: .2; filter: brightness(1); box-shadow: 0 0 0 0 transparent; }
  }
  /* Marquee for text that does not fit: slides to the end and back, with pauses. */
  .mq.mq-on { text-overflow: clip !important; }
  .mq-in { display: inline-block; will-change: transform; animation: lsMq var(--mq-t, 8s) ease-in-out infinite alternate; }
  @keyframes lsMq { 0%, 18% { transform: translateX(0); } 82%, 100% { transform: translateX(var(--mq-x, 0)); } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
`;

/* ------------------------------------------------------------ data store */
class SentinelStore {
  static for(hass) {
    const conn = hass.connection;
    if (!conn.__lsStore) conn.__lsStore = new SentinelStore(conn);
    return conn.__lsStore;
  }
  constructor(conn) {
    this.conn = conn;
    this.events = [];
    this.summary = null;
    this.options = {};
    this.error = null;
    this.listeners = new Set();
    this._started = false;
  }
  subscribe(fn) {
    this.listeners.add(fn);
    this._start();
    fn(this);
    return () => this.listeners.delete(fn);
  }
  _emit() { for (const fn of this.listeners) fn(this); }
  async _start() {
    if (this._started) return;
    this._started = true;
    try {
      await this.conn.subscribeMessage((opts) => { this.options = opts || {}; this._emit(); }, { type: `${WS}/config` });
      await this.conn.subscribeMessage(() => this.refreshSoon(), { type: `${WS}/subscribe` });
      this.conn.addEventListener("ready", () => this.refresh());
      await this.refresh();
    } catch (e) {
      this.error = e?.code === "unknown_command" ? "not_loaded" : (e?.message || String(e));
      this._started = false;
      this._emit();
    }
  }
  refreshSoon() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.refresh(), 150);
  }
  async refresh() {
    const res = await this.conn.sendMessagePromise({ type: `${WS}/list` });
    this.events = res.active || [];
    this.summary = res.summary;
    this.error = null;
    this._emit();
  }
  async archive(offset, limit) {
    const res = await this.conn.sendMessagePromise({ type: `${WS}/list`, archive: true, offset, limit });
    return { items: res.archive || [], total: res.archive_total || 0 };
  }
  history(id) { return this.conn.sendMessagePromise({ type: `${WS}/history`, event_id: id }); }
  async ack(id) { await this.conn.sendMessagePromise({ type: `${WS}/ack`, event_id: id }); this.refreshSoon(); }
  async unack(id) { await this.conn.sendMessagePromise({ type: `${WS}/unack`, event_id: id }); this.refreshSoon(); }
}

/* ---------------------------------------------------------- tap actions */
function fire(node, type, detail) {
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}
function navigate(path) {
  history.pushState(null, "", path);
  fire(window, "location-changed", { replace: false });
}
/** Relative path inside HA ("/..." but not "//" or "/\\", which point to another host). */
function safePath(p) {
  if (typeof p !== "string") return null;
  const v = p.trim();
  if (!v.startsWith("/") || v[1] === "/" || v[1] === "\\" || /[\u0000-\u001f\u007f]/.test(v)) return null;
  return v;
}
/** Link an event may open: relative path, http: or https: only (stored events are not trusted). */
function safeUrl(u) {
  if (typeof u !== "string") return null;
  const v = u.trim();
  if (v.startsWith("/")) return safePath(v);
  try {
    const url = new URL(v);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch (_e) {
    return null;
  }
}
/** True when the event has a tap action that runTapAction can perform. */
function hasTapAction(ev) {
  const a = ev.tap_action || (ev.source ? { action: "more-info" } : null);
  if (!a || a.action === "none") return false;
  if (a.action === "more-info") return !!(a.entity || a.entity_id || ev.source);
  return (a.action === "navigate" && !!safePath(a.navigation_path)) || (a.action === "url" && !!safeUrl(a.url_path));
}
function runTapAction(node, ev) {
  const a = ev.tap_action || (ev.source ? { action: "more-info" } : null);
  if (!a || a.action === "none") return false;
  if (a.action === "more-info") {
    const entityId = a.entity || a.entity_id || ev.source;
    if (!entityId) return false;
    fire(node, "hass-more-info", { entityId });
    return true;
  }
  if (a.action === "navigate") {
    const path = safePath(a.navigation_path);
    if (!path) return false;
    navigate(path);
    return true;
  }
  if (a.action === "url") {
    const url = safeUrl(a.url_path);
    if (!url) return false;
    window.open(url, "_blank", "noopener,noreferrer");
    return true;
  }
  return false;
}

/* ------------------------------------------------------------ sirens */
/** Siren entities that report "on" right now. */
function sirensOn(hass) {
  const st = hass?.states || {};
  return Object.keys(st).filter((e) => e.startsWith("siren.") && st[e].state === "on");
}
const sirenSig = (hass) => sirensOn(hass).join(",");
/**
 * Emergency button: turns off every siren (Sentinel repeats it for 2 minutes).
 * Shown only while a siren reports "on", unless `always` (panel).
 */
function sirenBtnHtml(hass, t, { always = false, style = "" } = {}) {
  const n = sirensOn(hass).length;
  if (!n && !always) return "";
  const hot = n > 0;
  const label = hot ? tr(hass, "sirens_off_n", { n }) : tr(hass, "sirens_off_all");
  return `<button class="ls-sirens-off" style="min-height: 48px; padding: 0 18px; border: 0; border-radius: 999px; display: flex; align-items: center; justify-content: center; gap: 10px; font-family: ${FONT}; font-size: 15px; font-weight: 650; cursor: pointer; background: ${hot ? t.alarm : t.pill}; color: ${hot ? "#FFFFFF" : t.text}; ${style}">
    <ha-icon icon="mdi:volume-off" style="--mdc-icon-size: 20px"></ha-icon><span>${esc(label)}</span></button>`;
}
const SIREN_RESULT_MS = 4000;  // how long the button shows the result before its label returns
function bindSirenBtns(root, hass) {
  root.querySelectorAll(".ls-sirens-off").forEach((b) => b.addEventListener("click", async (e) => {
    e.stopPropagation();
    const span = b.querySelector("span");
    const label = span.textContent;
    b.disabled = true;
    span.textContent = tr(hass, "sirens_off_busy");
    try {
      // Sentinel answers at once (it does not wait for the sirens); 10 s only guards a lost connection.
      const res = await Promise.race([
        hass.connection.sendMessagePromise({ type: `${WS}/sirens/off` }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10000)),
      ]);
      const n = (res?.sirens || []).length;
      span.textContent = n ? tr(hass, "sirens_off_done", { n }) : tr(hass, "sirens_off_none");
    } catch (err) {
      console.error("LUMICO Sentinel: silencing sirens failed", err);
      span.textContent = tr(hass, "sirens_off_failed");
    }
    // The cards re-render when the sirens go quiet; the panel does not, so the label is restored here.
    setTimeout(() => { if (b.isConnected) { span.textContent = label; b.disabled = false; } }, SIREN_RESULT_MS);
  }));
}

/* --------------------------------------------------- slide confirm (52/60) */
/* Mockup: track 60 px high, radius 30, knob 52 px at 4 px padding; fill = knob + 8 px;
   only the knob starts a drag; confirms at >= 90 % of travel. */
class LumicoSentinelSlideConfirm extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._x = 0;
    this._done = false;
  }
  set label(v) { this._label = v; this._paint(); }
  set doneLabel(v) { this._doneLabel = v; this._paint(); }
  connectedCallback() {
    if (this._built) return;
    this._built = true;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; user-select: none; -webkit-user-select: none; font-family: ${FONT}; }
        .track { position: relative; width: 100%; height: 60px; border-radius: 30px; overflow: hidden; background: var(--ls-track); }
        .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 60px; border-radius: 30px; background: var(--ls-oktile); }
        .label { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding-left: 44px;
                 font-size: 14px; font-weight: 500; color: var(--ls-sub); text-align: center; pointer-events: none; }
        .knob { position: absolute; top: 4px; left: 4px; width: 52px; height: 52px; border-radius: 26px; display: flex;
                align-items: center; justify-content: center; touch-action: none; cursor: grab;
                background: var(--ls-knob); color: var(--ls-knobfg); box-shadow: 0 2px 8px rgba(0,0,0,0.25); }
        .anim .knob { transition: left .25s ease, background .2s; }
        .anim .fill { transition: width .25s ease; }
        .done .knob { background: var(--ls-ok); color: var(--ls-card); cursor: default; }
        .done .label { color: var(--ls-ok); opacity: 1 !important; }
      </style>
      <div class="track anim"><div class="fill"></div><div class="label"></div>
        <div class="knob" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div></div>`;
    this._track = this.shadowRoot.querySelector(".track");
    this._fill = this.shadowRoot.querySelector(".fill");
    this._labelEl = this.shadowRoot.querySelector(".label");
    this._knob = this.shadowRoot.querySelector(".knob");
    this._knob.addEventListener("pointerdown", (e) => this._down(e));
    this._knob.addEventListener("pointermove", (e) => this._move(e));
    this._knob.addEventListener("pointerup", (e) => this._up(e));
    this._knob.addEventListener("pointercancel", (e) => this._up(e));
    this._paint();
  }
  get _max() { return this._track.clientWidth - 52 - 8; }
  _paint() {
    if (!this._knob) return;
    this._knob.setAttribute("aria-label", this.getAttribute("aria-label") || "");
    this._knob.innerHTML = svg(this._done ? "check" : "chevrons", 22, this._done ? 2.6 : 2.4);
    this._labelEl.textContent = this._done ? (this._doneLabel || "") : (this._label || "");
    this._track.classList.toggle("done", this._done);
    this._set(this._x);
  }
  _set(x) {
    this._x = x;
    this._knob.style.left = `${4 + x}px`;
    this._fill.style.width = `${x + 52 + 8}px`;
    const max = Math.max(1, this._max);
    this._labelEl.style.opacity = this._done ? "1" : String(Math.max(0, 1 - (x / max) * 1.4));
    this._knob.setAttribute("aria-valuenow", String(Math.round((x / max) * 100)));
  }
  _down(e) {
    if (this._done) return;
    e.preventDefault();
    this._drag = { start: e.clientX - this._x };
    this._track.classList.remove("anim");
    this._knob.setPointerCapture(e.pointerId);
  }
  _move(e) {
    if (!this._drag) return;
    this._set(Math.max(0, Math.min(this._max, e.clientX - this._drag.start)));
  }
  _up(e) {
    if (!this._drag) return;
    this._drag = null;
    try { this._knob.releasePointerCapture(e.pointerId); } catch (_) {}
    this._track.classList.add("anim");
    if (this._x >= this._max * 0.9) {
      this._done = true;
      this._x = this._max;
      this._paint();
      this.dispatchEvent(new CustomEvent("confirm"));
    } else {
      this._set(0);
    }
  }
  reset() {
    this._done = false;
    this._x = 0;
    if (this._track) this._track.classList.add("anim");
    this._paint();
  }
}
customElements.get("lumico-sentinel-slide-confirm") ||
  customElements.define("lumico-sentinel-slide-confirm", LumicoSentinelSlideConfirm);

/* --------------------------------------------------------------- dialogs */
function dialogVars(t) {
  return `--ls-track:${t.track};--ls-oktile:${t.okTile};--ls-sub:${t.sub};--ls-knob:${t.knob};--ls-knobfg:${t.knobFg};--ls-ok:${t.ok};--ls-card:${t.card};--nz-glow:${t.alarm}`;
}
const DIALOG_CSS = `
  ${BASE_CSS}
  .overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
  section { width: 420px; max-width: 100%; padding: 24px; border-radius: 24px; display: flex; flex-direction: column; gap: 20px;
            animation: lsIn .18s ease-out; }
  @keyframes lsIn { from { transform: translateY(8px); opacity: 0; } }
  .head { display: flex; align-items: center; gap: 14px; }
  .tile { width: 48px; height: 48px; border-radius: 14px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
  .tile ha-icon { --mdc-icon-size: 22px; }
  h2 { margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; }
  .hsub { font-size: 13px; }
  .rule { position: relative; height: 4px; border-radius: 2px; }
  figure { position: absolute; right: 0; top: 50%; transform: translateY(-50%); margin: 0; width: 96px; height: 96px;
           border-radius: 22px; overflow: hidden; }
  figure img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .info { display: flex; flex-direction: column; gap: 4px; min-height: 44px; font-size: 13px; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 52px; }
  .pillbtn { min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; display: flex; align-items: center; gap: 8px;
             font-size: 14px; font-weight: 600; cursor: pointer; }
  .undo { position: relative; width: 52px; height: 52px; flex-shrink: 0; }
  .undo svg.ring { position: absolute; inset: 0; transform: rotate(-90deg); }
  .undo button { position: absolute; top: 4px; left: 4px; width: 44px; height: 44px; border: 0; border-radius: 22px; display: flex;
                 align-items: center; justify-content: center; cursor: pointer; padding: 0; }
  .restore { min-height: 52px; padding: 0 18px 0 4px; border: 0; border-radius: 999px; display: flex; align-items: center; gap: 12px;
             cursor: pointer; background: transparent; font-size: 14px; font-weight: 600; }
  .restore .c { width: 44px; height: 44px; border-radius: 22px; display: flex; align-items: center; justify-content: center; }
  .hidden { visibility: hidden; }
`;

function openDialog(hass, render) {
  const store = SentinelStore.for(hass);
  const t = theme(store.options);
  const R = relief(store.options);
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  const api = { root, t, R, store, closed: false };
  const onKey = (e) => { if (e.key === "Escape") api.dismiss(); };
  api.close = () => { if (api.closed) return; api.closed = true; host.remove(); document.removeEventListener("keydown", onKey); };
  api.dismiss = api.close;
  document.addEventListener("keydown", onKey);
  render(api);
  root.querySelector(".overlay").addEventListener("click", (e) => { if (e.target.classList.contains("overlay")) api.dismiss(); });
  return api;
}
function sectionStyle(api) {
  const { t, R, store } = api;
  return `border: ${border(store.options)}; background-color: ${t.card}; background-image: ${R.img};
          box-shadow: 0 24px 60px rgba(0,0,0,0.35), ${R.sh}; color: ${t.text}; ${dialogVars(t)}`;
}
function headHtml(hass, api, ev, sub, tileColor, withPhoto) {
  const { t } = api;
  return `<div class="head" style="${withPhoto ? "padding-right: 104px" : ""}">
      <div class="tile" style="background: ${tileColor}; color: ${t.card}"><ha-icon icon="${esc(iconOf(ev))}"></ha-icon></div>
      <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0">
        <h2 style="color: ${t.text}">${esc(eventTitle(hass, ev))}</h2>
        <div class="hsub" style="color: ${t.sub}">${esc(sub)}</div>
      </div></div>
    <div class="rule" style="background: ${t.rule}">${withPhoto ? `<figure style="border: 4px solid ${t.rule}; background: ${t.track}"><img src="${esc(ev.image)}" alt=""></figure>` : ""}</div>`;
}

/** Confirm (acknowledge) — mockup Potwierdzenie. ack is sent when the window closes.
 *  For a no_ack event the slider hides it instead (ack = hidden while active), and
 *  `node` (the card) lets the dialog run the event's tap action from an "Open" button. */
function openConfirm(hass, ev, node) {
  return openDialog(hass, (api) => {
    const { t, root, store } = api;
    const withPhoto = !!ev.image;
    const maint = ev.type === "maintenance";
    const hide = !!ev.no_ack;
    const canOpen = hide && node && hasTapAction(ev);
    const msg = eventMessage(hass, ev);
    const sub = [tr(hass, `t_${ev.type}`), shortTime(hass, ev.last_at)].filter(Boolean).join(" · ");
    const lines = [
      msg ? `<span style="color: ${t.text}; font-size: 14px">${esc(msg)}</span>` : "",
      `<span>${esc(ev.count > 1 ? tr(hass, "occurred_n", { when: absTime(hass, ev.raised_at), n: ev.count }) : tr(hass, "occurred", { when: absTime(hass, ev.raised_at) }))}</span>`,
      ev.count > 1 ? `<span>${esc(tr(hass, "last", { when: absTime(hass, ev.last_at) }))}</span>` : "",
      ev.cleared_at ? `<span>${esc(tr(hass, "cleared", { when: absTime(hass, ev.cleared_at) }))}</span>` : "",
      ev.acked ? `<span style="color: ${t.text}">${esc(tr(hass, "already_acked"))}</span>` : "",
    ].join("");
    root.innerHTML = `<style>${DIALOG_CSS}</style>
      <div class="overlay" style="background: ${t.scrim}">
        <section role="dialog" aria-label="${esc(eventTitle(hass, ev))}" style="${sectionStyle(api)}">
          ${headHtml(hass, api, ev, sub, sevColor(t, ev.severity), withPhoto)}
          <div class="info" style="color: ${t.sub}; ${withPhoto ? "padding-right: 104px" : ""}">${lines}</div>
          ${ev.acked ? "" : `<lumico-sentinel-slide-confirm aria-label="${esc(tr(hass, "slide_aria"))}"></lumico-sentinel-slide-confirm>`}
          <div class="foot">
            <div class="undo hidden">
              <svg class="ring" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
                <circle cx="26" cy="26" r="24" fill="none" stroke="${t.divider}" stroke-width="3"></circle>
                <circle class="prog" cx="26" cy="26" r="24" fill="none" stroke="${t.alarm}" stroke-width="3" stroke-linecap="round" stroke-dasharray="150.8" stroke-dashoffset="0"></circle>
              </svg>
              <button aria-label="${esc(tr(hass, "undo"))}" style="background: ${t.alarm}; color: ${t.card}">${svg("undo", 20, 2.4)}</button>
            </div>
            <div style="display: flex; gap: 8px">
              ${canOpen ? `<button class="pillbtn go" style="background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "open_btn"))}</button>` : ""}
              <button class="pillbtn close" style="background: ${t.pill}; color: ${t.text}">${esc(tr(hass, ev.acked ? "close" : "cancel"))}</button>
            </div>
          </div>
        </section>
      </div>`;
    root.querySelector(".go")?.addEventListener("click", () => { api.close(); runTapAction(node, ev); });
    const slider = root.querySelector("lumico-sentinel-slide-confirm");
    const undoBox = root.querySelector(".undo");
    const prog = root.querySelector(".prog");
    const closeBtn = root.querySelector(".close");
    let timer = null, deadline = 0, done = false, committed = false;
    const commit = async () => {
      if (committed) return;
      committed = true;
      clearInterval(timer);
      api.close();
      try { await store.ack(ev.id); } catch (e) { console.error("LUMICO Sentinel ack failed", e); }
    };
    api.dismiss = () => (done ? commit() : api.close());
    closeBtn.addEventListener("click", () => api.dismiss());
    if (!slider) return;
    slider.label = tr(hass, hide ? "slide_hide" : maint ? "slide_done" : "slide_ack");
    slider.doneLabel = tr(hass, hide ? "done_hide" : maint ? "done_maint" : "done_ack");
    const tick = () => {
      const left = deadline - Date.now();
      if (left <= 0) { commit(); return; }
      prog.setAttribute("stroke-dashoffset", String(150.8 * (1 - left / 5000)));
      closeBtn.textContent = tr(hass, "back_s", { s: Math.ceil(left / 1000) });
    };
    slider.addEventListener("confirm", () => {
      done = true;
      deadline = Date.now() + 5000;
      undoBox.classList.remove("hidden");
      tick();
      timer = setInterval(tick, 100);
    });
    undoBox.querySelector("button").addEventListener("click", () => {
      clearInterval(timer);
      done = false;
      undoBox.classList.add("hidden");
      prog.setAttribute("stroke-dashoffset", "0");
      closeBtn.textContent = tr(hass, "cancel");
      slider.reset();
    });
  });
}

/** Restore (archived event) — mockup Przywracanie. */
function openRestore(hass, ev) {
  return openDialog(hass, (api) => {
    const { t, root, store } = api;
    const withPhoto = !!ev.image;
    const sub = [tr(hass, `t_${ev.type}`), tr(hass, "archived")].join(" · ");
    root.innerHTML = `<style>${DIALOG_CSS}</style>
      <div class="overlay" style="background: ${t.scrim}">
        <section role="dialog" aria-label="${esc(eventTitle(hass, ev))}" style="${sectionStyle(api)}">
          ${headHtml(hass, api, ev, sub, t.archTile, withPhoto)}
          <div class="info lines" style="color: ${t.sub}; ${withPhoto ? "padding-right: 104px" : ""}">
            <span>${esc(ev.count > 1 ? tr(hass, "occurred_n", { when: absTime(hass, ev.raised_at), n: ev.count }) : tr(hass, "occurred", { when: absTime(hass, ev.raised_at) }))}</span>
            ${ev.cleared_at ? `<span>${esc(tr(hass, "cleared", { when: absTime(hass, ev.cleared_at) }))}</span>` : ""}
            ${ev.acked_at ? `<span class="ackline">${esc(tr(hass, "acked", { when: absTime(hass, ev.acked_at) }))}</span>` : ""}
          </div>
          <div class="foot">
            <button class="restore" style="color: ${t.text}"><span class="c" style="background: ${t.alarm}; color: ${t.card}">${svg("undo", 20, 2.4)}</span>${esc(tr(hass, "restore"))}</button>
            <button class="pillbtn close" style="background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "close"))}</button>
          </div>
        </section>
      </div>`;
    root.querySelector(".close").addEventListener("click", () => api.close());
    root.querySelector(".restore").addEventListener("click", async () => {
      api.close();
      try { await store.unack(ev.id); } catch (e) { console.error("LUMICO Sentinel restore failed", e); }
    });
    // who acknowledged (last ack in history)
    store.history(ev.id).then((res) => {
      const ack = (res.history || []).filter((h) => h.kind === "ack").pop();
      const el = root.querySelector(".ackline");
      if (ack && ack.data && ack.data.user && el) {
        el.textContent = tr(hass, "acked_by", { when: absTime(hass, ev.acked_at), user: ack.data.user });
      }
    }).catch(() => {});
  });
}

const LIST_POPUP_TIMEOUT = 30;   // s without a touch (widget option popup_timeout, 0 = never)
const LIST_POPUP_DONE_DELAY = 2000; // ms: closes this long after the last event was handled

/**
 * Pop-up with the full event list (opened from the widget).
 * Closes by itself after `timeout` s without any touch, key or scroll (anywhere,
 * so a confirm dialog opened from it keeps it open), and shortly after the last
 * event on it was handled, so a wall tablet does not keep it for the next person.
 */
function openListPopup(hass, { timeout } = {}) {
  const store = SentinelStore.for(hass);
  const t = theme(store.options);
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  const idleMs = Math.max(0, Number(timeout ?? LIST_POPUP_TIMEOUT) || 0) * 1000;
  let idleT = null, doneT = null, unsub = null;
  const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];
  const onActivity = () => {
    if (!idleMs) return;
    clearTimeout(idleT);
    idleT = setTimeout(close, idleMs);
  };
  const onKey = (e) => { if (e.key === "Escape" && host === document.body.lastElementChild) close(); };
  const close = () => {
    if (!host.isConnected) return;
    host.remove();
    clearTimeout(idleT); clearTimeout(doneT);
    if (unsub) unsub();
    document.removeEventListener("keydown", onKey);
    ACTIVITY.forEach((ev) => document.removeEventListener(ev, onActivity, true));
  };
  document.addEventListener("keydown", onKey);
  ACTIVITY.forEach((ev) => document.addEventListener(ev, onActivity, { capture: true, passive: true }));
  onActivity();
  // Everything handled (the list went from something to nothing): close shortly after.
  let had = store.events.some((e) => !e.acked && !e.no_ack);
  unsub = store.subscribe((st) => {
    const has = st.events.some((e) => !e.acked && !e.no_ack);
    if (had && !has) { clearTimeout(doneT); doneT = setTimeout(close, LIST_POPUP_DONE_DELAY); }
    if (has) clearTimeout(doneT);
    had = has;
  });
  root.innerHTML = `<style>${BASE_CSS}
      .overlay { position: fixed; inset: 0; z-index: 9999; overflow: auto; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 14px; padding: 40px 16px; box-sizing: border-box; animation: lsIn .18s ease-out; }
      @keyframes lsIn { from { opacity: 0; } }
      .wrap { width: 520px; max-width: 100%; }
    </style>
    <div class="overlay" style="background: ${t.scrim}">
      <div class="wrap"></div>
      <button class="close" style="min-height: 44px; padding: 0 22px; border: 0; border-radius: 999px; font-family: ${FONT}; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "close"))}</button>
    </div>`;
  const card = document.createElement("lumico-sentinel-list-card");
  card.setConfig({ default_view: "active", in_panel: true });
  card.hass = hass;
  root.querySelector(".wrap").appendChild(card);
  const ov = root.querySelector(".overlay");
  ov.addEventListener("scroll", onActivity, { passive: true });  // scroll does not leave the shadow root
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  root.querySelector(".close").addEventListener("click", close);
  return close;
}

/* ------------------------------------------------------------ base card */
class SentinelCardBase extends HTMLElement {
  set hass(hass) {
    this._hass = hass;
    if (!this._unsub) {
      this._store = SentinelStore.for(hass);
      this._unsub = this._store.subscribe(() => this._render());
    }
    // The siren button follows siren states, which do not come through the store.
    const sig = sirenSig(hass);
    if (sig !== this._sirenSig) {
      const first = this._sirenSig === undefined;
      this._sirenSig = sig;
      if (!first && this._ready()) this._render();
    }
  }
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    if (this._hass && !this._unsub) this.hass = this._hass;
    this._render();
    this._tick = setInterval(() => this._render(), 60000);
  }
  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._unsub) { this._unsub(); this._unsub = null; }
  }
  _ready() { return this.shadowRoot && this._hass && this._store; }
  _errorHtml() {
    return `<ha-card style="padding:16px">${esc(tr(this._hass, "not_loaded"))}<br><small>${esc(this._store.error)}</small></ha-card>`;
  }
}

/* ------------------------------------------------------------ list card */
class LumicoSentinelListCard extends SentinelCardBase {
  static getStubConfig() { return {}; }
  static getConfigForm() {
    const h = currentHass();
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "default_view", selector: { select: { mode: "dropdown", options: [
          { value: "active", label: tr(h, "tab_active") }, { value: "all", label: tr(h, "tab_all") },
        ] } } },
        { name: "archive_page", selector: { number: { min: 10, max: 200, step: 10, mode: "box" } } },
      ],
      computeLabel: (s) => tr(currentHass(), `f_${s.name}`),
    };
  }
  setConfig(config) {
    this._config = { archive_page: 30, ...config };
    this._tab = this._config.default_view === "all" ? "all" : "active";
    this._archive = [];
    this._archiveTotal = 0;
    if (this._tab === "all" && this._store) this._loadArchive(true);
  }
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  set hass(hass) {
    const first = !this._store;
    super.hass = hass;
    if (first && this._tab === "all") this._loadArchive(true);
  }
  async _loadArchive(reset) {
    const offset = reset ? 0 : this._archive.length;
    const { items, total } = await this._store.archive(offset, this._config.archive_page);
    this._archive = reset ? items : this._archive.concat(items);
    this._archiveTotal = total;
    this._render();
  }
  _render() {
    if (!this._ready()) return;
    const hass = this._hass, st = this._store;
    if (st.error) { this.shadowRoot.innerHTML = this._errorHtml(); return; }
    const t = theme(st.options), R = relief(st.options);
    const evs = st.events;
    const toAck = evs.filter((e) => !e.acked && !e.no_ack).length;
    const all = this._tab === "all";
    const on = `background: ${t.pillOn}; color: ${t.pillOnFg}`, off = `background: transparent; color: ${t.sub}`;
    const topSev = st.summary?.top_severity;
    const headColor = topSev ? sevColor(t, topSev) : t.ok;
    const headAnim = st.summary?.alarms_unacked ? BLINK : "none";
    const row = (ev) => {
      const c = sevColor(t, ev.severity);
      const anim = ev.severity === "alarm" && !ev.acked && !ev.no_ack ? BLINK : "none";
      const msg = eventMessage(hass, ev);
      return `<div class="row" data-id="${ev.id}" style="display: flex; align-items: center; gap: 14px; padding: 10px 0; opacity: ${ev.acked ? 0.6 : 1}; cursor: pointer">
        <div style="width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${c}; color: ${t.card}; animation: ${anim}">
          <ha-icon icon="${esc(iconOf(ev))}" style="--mdc-icon-size: 20px"></ha-icon></div>
        <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0">
            <span style="font-size: 15px; font-weight: 600; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(eventTitle(hass, ev))}</span>
            ${ev.count > 1 ? `<span style="font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: ${c}; color: ${t.card}; flex-shrink: 0">×${ev.count}</span>` : ""}
          </div>
          <div style="font-size: 13px; color: ${t.sub}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc([msg, shortTime(hass, ev.last_at)].filter(Boolean).join(" · "))}</div>
        </div>
        ${ev.no_ack ? "" : !ev.acked
          ? `<button class="ack" style="min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; display: flex; align-items: center; font-size: 13px; font-weight: 600; flex-shrink: 0; cursor: pointer; background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "ack_btn"))}</button>`
          : ev.active ? `<span style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; flex-shrink: 0; color: ${t.sub}">${svg("check", 14, 2.4)}${esc(tr(hass, "still_active"))}</span>` : ""}
      </div>`;
    };
    const archRow = (ev) => {
      const msg = eventMessage(hass, ev);
      return `<div class="arow" data-id="${ev.id}" style="display: flex; align-items: center; gap: 14px; padding: 10px 0; cursor: pointer">
        <div style="width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${t.archTile}; color: ${t.card}">
          <ha-icon icon="${esc(iconOf(ev))}" style="--mdc-icon-size: 20px"></ha-icon></div>
        <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">
          <span style="font-size: 15px; font-weight: 500; color: ${t.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(eventTitle(hass, ev))}</span>
          <span style="font-size: 13px; color: ${t.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc([msg, shortTime(hass, ev.acked_at || ev.cleared_at)].filter(Boolean).join(" · "))}</span>
        </div></div>`;
    };
    this.shadowRoot.innerHTML = `<style>${BASE_CSS}</style>
      <ha-card style="background: none; border: none; box-shadow: none; --nz-glow: ${t.alarm}">
      <section style="padding: 20px; border-radius: 24px; border: ${border(st.options)}; background-color: ${t.card}; background-image: ${R.img}; box-shadow: ${R.sh}; display: flex; flex-direction: column; font-family: ${FONT}">
        <header style="display: flex; align-items: center; gap: 12px">
          <div style="position: relative; width: 44px; height: 44px; border-radius: 14px; background: ${headColor}; color: ${t.card}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; animation: ${headAnim}">${svg("bell", 22)}</div>
          <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
            <h2 style="margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(this._config.title || tr(hass, "title"))}</h2>
            <div style="font-size: 13px; color: ${t.sub}">${esc(tr(hass, "summary", { new: toAck, active: evs.length }))}</div>
          </div>
          ${hass.user?.is_admin && !this._config.in_panel ? `<button class="gear" aria-label="${esc(tr(hass, "settings"))}" title="${esc(tr(hass, "settings"))}" style="width: 36px; height: 36px; border: 0; border-radius: 999px; padding: 0; flex-shrink: 0; display: flex; align-items: center; justify-content: center; cursor: pointer; background: transparent; color: ${t.muted}">${svg("gear", 18)}</button>` : ""}
          <div role="group" aria-label="${esc(tr(hass, "filter"))}" style="display: flex; padding: 4px; gap: 2px; border-radius: 999px; background: ${t.pill}">
            <button data-tab="active" style="min-height: 36px; padding: 0 14px; border: 0; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer; ${all ? off : on}">${esc(tr(hass, "tab_active"))}</button>
            <button data-tab="all" style="min-height: 36px; padding: 0 14px; border: 0; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer; ${all ? on : off}">${esc(tr(hass, "tab_all"))}</button>
          </div>
        </header>
        ${sirenBtnHtml(hass, t, { style: "margin-top: 16px" })}
        <div style="height: 1px; margin: 16px 0 8px; background: ${t.divider}"></div>
        ${evs.length ? evs.map(row).join("") : `<div style="display: flex; align-items: center; gap: 14px; padding: 10px 0">
            <div style="width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${t.ok}; color: ${t.card}">${svg("check", 20, 2.4)}</div>
            <span style="font-size: 15px; font-weight: 500; color: ${t.sub}">${esc(tr(hass, "no_events"))}</span></div>`}
        ${all ? `<div style="margin: 14px 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${t.muted}">${esc(tr(hass, "archive"))}</div>
          ${this._archive.map(archRow).join("")}
          ${this._archive.length < this._archiveTotal ? `<button class="more" style="margin-top: 8px; min-height: 44px; border: 0; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer; background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "load_more"))}</button>` : ""}` : ""}
      </section></ha-card>`;
    const root = this.shadowRoot;
    applyMarquee(root);
    bindSirenBtns(root, hass);
    root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
      this._tab = b.dataset.tab;
      if (this._tab === "all") this._loadArchive(true); else this._render();
    }));
    root.querySelector(".gear")?.addEventListener("click", () => navigate("/lumico-sentinel"));
    root.querySelector(".more")?.addEventListener("click", () => this._loadArchive(false));
    root.querySelectorAll(".row").forEach((r) => r.addEventListener("click", (e) => {
      const ev = evs.find((x) => x.id === Number(r.dataset.id));
      if (!ev) return;
      if (e.target.closest(".ack")) { openConfirm(hass, ev); return; }
      if (ev.no_ack) { openConfirm(hass, ev, this); return; }
      if (!runTapAction(this, ev)) openConfirm(hass, ev);
    }));
    root.querySelectorAll(".arow").forEach((r) => r.addEventListener("click", () => {
      const ev = this._archive.find((x) => x.id === Number(r.dataset.id));
      if (ev) openRestore(hass, ev);
    }));
  }
}
customElements.get("lumico-sentinel-list-card") ||
  customElements.define("lumico-sentinel-list-card", LumicoSentinelListCard);

/* ---------------------------------------------------------- widget card */
class LumicoSentinelWidgetCard extends SentinelCardBase {
  static getStubConfig() { return {}; }
  static getConfigForm() {
    return {
      schema: [
        { name: "list_path", selector: { navigation: {} } },
        { name: "hide_when_empty", selector: { boolean: {} } },
        { name: "popup_timeout", selector: { number: { min: 0, max: 600, step: 5, mode: "box" } } },
      ],
      computeLabel: (s) => tr(currentHass(), `f_${s.name}`),
    };
  }
  setConfig(config) { this._config = { ...config }; this._open = false; if (this._store) this._render(); }
  set editMode(v) { this._editMode = !!v; if (this._store) this._render(); }
  get editMode() { return this._editMode; }
  set preview(v) { this._preview = !!v; if (this._store) this._render(); }
  get preview() { return this._preview; }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 6, min_columns: 4, rows: "auto" }; }
  _render() {
    if (!this._ready()) return;
    const hass = this._hass, st = this._store;
    if (st.error) { this.shadowRoot.innerHTML = this._errorHtml(); return; }
    const opts = st.options;
    const t = theme(opts), R = relief(opts);
    t.sub = t.subWidget;
    const tint = Math.max(0.1, Math.min(0.5, Number(opts.widget_tint ?? 0.4)));
    // Only unacknowledged events take the top spot; acknowledged-but-ongoing ones stay in the strip.
    const pending = st.events.filter((e) => !e.acked);
    const ackedActive = st.events.filter((e) => e.acked);
    const evs = [...pending, ...ackedActive];
    const top = pending[0], next = top ? evs[1] : null;
    const isOk = !top;
    const allAcked = !top && ackedActive.length > 0;
    // Optional: hide the whole card when nothing needs attention (still visible in the dashboard editor).
    const hide = isOk && this._config.hide_when_empty && !this.editMode && !this.preview && !sirensOn(hass).length;
    if (hide !== !!this._hiddenState) {
      this._hiddenState = hide;
      this.hidden = hide;
      this.style.display = hide ? "none" : "";
      fire(this, "card-visibility-changed", { value: !hide });
    }
    if (hide) { this.shadowRoot.innerHTML = ""; return; }
    const topColor = top ? sevColor(t, top.severity) : t.ok;
    const cardBg = isOk ? t.card : mixHex(topColor, t.card, tint);
    const nextColor = next ? sevColor(t, next.severity) : null;
    const stripBg = next ? mixHex(nextColor, t.card, Math.min(0.5, tint + 0.15)) : t.card;
    const listPath = this._config.list_path;
    let body;
    if (isOk) {
      body = `<div class="top" style="min-height: 88px; padding: 18px; display: flex; align-items: center; gap: 14px; cursor: pointer">
          <span style="width: 48px; height: 48px; border-radius: 14px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${t.okTile}; color: ${t.ok}; opacity: 0.7">${svg("check", 22, 2.4)}</span>
          <span style="display: flex; flex-direction: column; gap: 3px; opacity: 0.7">
            <span style="font-size: 17px; font-weight: 650; color: ${t.sub}">${esc(tr(hass, allAcked ? "all_acked" : "all_good"))}</span>
            <span style="font-size: 13px; color: ${t.muted}">${esc(allAcked ? tr(hass, "n_still_active", { n: ackedActive.length }) : tr(hass, "no_tasks"))}</span>
          </span></div>`;
    } else {
      const anim = top.severity === "alarm" && !top.acked && !top.no_ack ? BLINK : "none";
      body = `<div class="top" style="min-height: 104px; padding: 18px; display: flex; align-items: center; gap: 14px; cursor: pointer">
          <span style="width: 52px; height: 52px; border-radius: 15px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${topColor}; color: ${t.card}; animation: ${anim}">
            <ha-icon icon="${esc(iconOf(top))}" style="--mdc-icon-size: 24px"></ha-icon></span>
          <span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">
            <span style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ${t.sub}">${esc(tr(hass, `prio_${top.severity}`))}</span>
            <span style="font-size: 17px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(eventTitle(hass, top))}</span>
            <span style="font-size: 13px; color: ${t.sub}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(eventMessage(hass, top))}</span>
          </span>
          <span style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex-shrink: 0">
            <span style="font-size: 12px; color: ${t.sub}">${esc(shortTime(hass, top.last_at))}</span>
            ${top.count > 1 ? `<span style="font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: ${topColor}; color: ${t.card}">×${top.count}</span>` : ""}
          </span></div>`;
    }
    const strip = !isOk && next ? `
      <button class="strip" aria-expanded="${this._open}" style="width: 100%; min-height: 44px; padding: 0 12px 0 18px; border: 0; display: flex; align-items: center; gap: 10px; cursor: pointer; text-align: left; background: ${stripBg}; color: ${t.text}; font-family: ${FONT}">
        <span style="width: 10px; height: 10px; border-radius: 5px; flex-shrink: 0; background: ${nextColor}"></span>
        <span style="font-size: 13px; font-weight: 700; flex-shrink: 0">+${evs.length - 1}</span>
        <span style="flex: 1; min-width: 0; font-size: 13px; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(tr(hass, "next", { title: eventTitle(hass, next) }))}</span>
        <span style="width: 28px; height: 28px; border-radius: 999px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${t.widgetPill}; color: ${t.sub}; transform: rotate(${this._open ? 180 : 0}deg); transition: transform 0.2s ease">${svg("chevronDown", 16, 2.2)}</span>
      </button>
      ${this._open ? `<div style="padding: 6px 18px 16px; background: ${stripBg}">
        ${evs.slice(1).map((e) => `<div class="mini" data-id="${e.id}" style="display: flex; align-items: center; gap: 12px; padding: 8px 0; cursor: pointer; opacity: ${e.acked ? 0.6 : 1}">
            <span style="width: 32px; height: 32px; border-radius: 10px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${sevColor(t, e.severity)}; color: ${t.card}">
              <ha-icon icon="${esc(iconOf(e))}" style="--mdc-icon-size: 16px"></ha-icon></span>
            <span style="flex: 1; min-width: 0; font-size: 14px; font-weight: 500; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(eventTitle(hass, e))}</span>
            <span style="font-size: 12px; color: ${t.sub}; flex-shrink: 0">${esc(shortTime(hass, e.last_at))}</span></div>`).join("")}
        ${listPath ? `<a class="golist" href="${esc(listPath)}" style="margin-top: 8px; min-height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 14px; font-weight: 600; background: ${t.widgetPill}; color: ${t.text}">${esc(tr(hass, "go_to_list"))}${svg("arrowRight", 16, 2.2)}</a>` : ""}
      </div>` : ""}` : "";
    this.shadowRoot.innerHTML = `<style>${BASE_CSS}</style>
      <ha-card style="background: none; border: none; box-shadow: none; --nz-glow: ${t.alarm}">
      <section style="border-radius: 20px; border: ${border(opts)}; background: ${cardBg}; overflow: hidden; transition: background 0.3s ease; font-family: ${FONT}">
        <div style="background-image: ${R.img}; box-shadow: ${R.sh}">${body}</div>
        ${strip}
        ${sirenBtnHtml(hass, t, { style: "width: calc(100% - 24px); margin: 0 12px 12px" })}
      </section></ha-card>`;
    const root = this.shadowRoot;
    applyMarquee(root);
    bindSirenBtns(root, hass);
    root.querySelector(".top")?.addEventListener("click", () => openListPopup(hass, { timeout: this._config.popup_timeout }));
    root.querySelector(".strip")?.addEventListener("click", () => { this._open = !this._open; this._render(); });
    root.querySelectorAll(".mini").forEach((m) => m.addEventListener("click", () => {
      const ev = evs.find((x) => x.id === Number(m.dataset.id));
      if (!ev) return;
      openConfirm(hass, ev, this);
    }));
    root.querySelector(".golist")?.addEventListener("click", (e) => { e.preventDefault(); navigate(listPath); });
  }
}
customElements.get("lumico-sentinel-widget-card") ||
  customElements.define("lumico-sentinel-widget-card", LumicoSentinelWidgetCard);

/* ================================================================ panel */
/* Sidebar panel (admins only): supervised items + global settings.
   Styles from the design canvas mockups "Ustawienia" and "Kreator". */

const PANEL_FIELD = { dark: "#2A2A2A", light: "#F2F2F2" };
const KREATOR_FIELD = { dark: "#262626", light: "#F2F2F2" };
const PRESETS = [
  { name: "Głębokie", en: "Deep", a: "#FA3C3C", w: "#F0A028", i: "#3D8BFA", r: "#2EBD6B", def: true },
  { name: "Pastelowe", en: "Pastel", a: "#F26D6D", w: "#F2B24C", i: "#6AAEF5", r: "#6CCB8F" },
  { name: "Koral", en: "Coral", a: "#FF7F66", w: "#FFC857", i: "#4FA3F7", r: "#4FD1A5" },
  { name: "Malina", en: "Raspberry", a: "#E0447A", w: "#F0A04B", i: "#5B7FE8", r: "#3BB273" },
  { name: "Stonowane", en: "Muted", a: "#C96A6A", w: "#C9A25A", i: "#6A8FB8", r: "#7FA88A" },
];
const OPT_DEFAULTS = {
  color_alarm: "#FA3C3C", color_warning: "#F0A028", color_info: "#3D8BFA", color_reminder: "#2EBD6B", theme: "dark", relief: -0.5, widget_tint: 0.4,
  border_width: 0, border_color: "#4A4A4A", border_opacity: 1, startup_grace_minutes: 15, retention_days: 730,
};
const TYPE_DEF = {
  battery: { icon: "mdi:battery-alert-variant-outline", sev: "warning", config: { mode: "auto", threshold: 15, skip_mobile: true, entities: [], exclude: [] } },
  offline: { icon: "mdi:wifi-off", sev: "warning", config: { entities: [], minutes: 10 } },
  safety: { icon: "mdi:shield-alert-outline", sev: "alarm", config: { device_classes: ["moisture", "smoke", "gas", "carbon_monoxide"], exclude: [], offline_minutes: 30 } },
  detection: { icon: "mdi:gauge", sev: "alarm", config: { entity: "", condition: "equals", value: "", for_minutes: 0, window_from: null, window_to: null } },
  maintenance: { icon: "mdi:wrench-outline", sev: "reminder", config: { mode: "from_done", every: 3, unit: "mo", start: null } },
  automation: { icon: "mdi:robot-outline", sev: "warning", config: { key: "" } },
};
const TYPE_ORDER = ["safety", "battery", "offline", "detection", "maintenance", "automation"];
const SVG_ALERT = '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"></path><path d="M12 9v4M12 17h.01"></path>';
const SVG_WARN = '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"></path><path d="M12 9v4M12 17h.01"></path>';
const SVG_INFO = '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"></path><path d="M12 16v-4M12 8h.01"></path>';
const SVG_BELL_R = '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path>';
const SVG_PLUS = '<path d="M12 5v14M5 12h14"></path>';
const SVG_CHEV_R = '<path d="m9 18 6-6-6-6"></path>';
const svgRaw = (paths, size, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** Makes sure HA's form elements (ha-form → selectors) are defined. */
let _haFormReady;
function ensureHaForm() {
  if (customElements.get("ha-form")) return Promise.resolve();
  if (!_haFormReady) {
    _haFormReady = (async () => {
      try {
        const helpers = await window.loadCardHelpers();
        const card = await helpers.createCardElement({ type: "tile", entity: "sun.sun" });
        await card.constructor.getConfigElement();
      } catch (e) { console.warn("LUMICO Sentinel: could not preload ha-form", e); }
      await Promise.race([customElements.whenDefined("ha-form"), new Promise((r) => setTimeout(r, 4000))]);
    })();
  }
  return _haFormReady;
}

const PANEL_CSS = `
  ${BASE_CSS}
  :host { display: block; min-height: 100vh; }
  input[type=color] { -webkit-appearance: none; appearance: none; border: 0; padding: 0; background: transparent; cursor: pointer; }
  input[type=color]::-webkit-color-swatch-wrapper { padding: 0; }
  input[type=color]::-webkit-color-swatch { border: 0; border-radius: 12px; }
  input[type=color]::-moz-color-swatch { border: 0; border-radius: 12px; }
  input[type=range] { width: 100%; cursor: pointer; margin: 0; }
  input, select { font-family: inherit; outline: none; }
  input:disabled { cursor: default; }
  .bar { height: 56px; display: flex; align-items: center; gap: 8px; padding: 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 520px)); gap: 24px; justify-content: center; align-items: start; padding: 8px 24px 40px; }
  .lbl { font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
  .row { display: flex; align-items: center; gap: 14px; padding: 10px 0; cursor: pointer; }
`;

class LumicoSentinelPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._items = null;
    this._opts = null;
    this._saveT = null;
  }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._init();
    const mb = this.shadowRoot.querySelector("ha-menu-button");
    if (mb) { mb.hass = hass; mb.narrow = this._narrow; }
    if (this._listCard) this._listCard.hass = hass;
  }
  set narrow(v) { this._narrow = v; const mb = this.shadowRoot.querySelector("ha-menu-button"); if (mb) mb.narrow = v; }
  set panel(_v) {}
  connectedCallback() {
    if (!this._onScrollNtf) {
      this._onScrollNtf = () => this.scrollToNotify();
      window.addEventListener("lumico-sentinel-scroll-notify", this._onScrollNtf);
    }
  }
  scrollToNotify() {
    const sec = this.shadowRoot.querySelector(`section[aria-label="${this._t("n_title")}"]`);
    sec?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  set route(_v) {}
  async _init() {
    this._store = SentinelStore.for(this._hass);
    this._unsub = this._store.subscribe((st) => {
      if (!this._opts || !this._dirty) this._opts = { ...OPT_DEFAULTS, ...st.options };
      this._render();
    });
    await this._loadItems();
    // Keep counts, channels and due dates fresh (e.g. panel opened while HA was still starting).
    clearInterval(this._refreshT);
    this._refreshT = setInterval(() => { if (!document.hidden && !this.shadowRoot.activeElement) this._loadItems(); }, 30000);
  }
  disconnectedCallback() { clearTimeout(this._retryT); clearInterval(this._refreshT); if (this._unsub) { this._unsub(); this._unsub = null; this._hass = null; } }
  async _loadItems() {
    clearTimeout(this._retryT);
    if (!this._hass) return;
    try {
      const res = await this._hass.connection.sendMessagePromise({ type: `${WS}/items/list` });
      this._items = res.items;
      this._error = null;
      const o = (await this._hass.connection.sendMessagePromise({ type: `${WS}/options/get` })).options || {};
      if (!this._ntfDirty) {
        this._ntf = {
          notify: o.notify || {}, push_off: o.push_off || [],
          email: { account: "", recipients: "", ...(o.email || {}) },
          digest: { enabled: false, time: "09:00", push: [], email: false, ...(o.digest || {}) },
        };
      }
    } catch (e) {
      // Integration still starting (or connection lost): keep what we have and try again.
      if (this._items == null) this._items = null;
      this._retryT = setTimeout(() => this._loadItems(), 5000);
    }
    this._render();
  }
  _t(k, p) { return tr(this._hass, k, p); }
  _theme() {
    const o = this._opts || OPT_DEFAULTS;
    const t = theme(o);
    t.field = PANEL_FIELD[o.theme === "light" ? "light" : "dark"];
    return t;
  }
  _saveOpts(patch) {
    this._opts = { ...this._opts, ...patch };
    this._dirty = true;
    this._render();
    clearTimeout(this._saveT);
    this._saveT = setTimeout(async () => {
      const send = {};
      for (const k of Object.keys(OPT_DEFAULTS)) send[k] = this._opts[k];
      try { await this._hass.connection.sendMessagePromise({ type: `${WS}/options/set`, options: send }); }
      catch (e) { console.error("LUMICO Sentinel options", e); }
      this._dirty = false;
    }, 350);
  }
  async _resetOpts() {
    clearTimeout(this._saveT);
    this._dirty = false;
    this._opts = { ...OPT_DEFAULTS };
    this._render();
    await this._hass.connection.sendMessagePromise({ type: `${WS}/options/set`, options: {}, reset: true });
  }

  _render() {
    if (!this._hass || !this._opts) return;
    const hass = this._hass, o = this._opts, t = this._theme(), R = relief(o);
    const keepScroll = this.shadowRoot.querySelector(".scroller")?.scrollTop || 0;
    const sec = `border-radius: 24px; border: ${border(o)}; background-color: ${t.card}; background-image: ${R.img}; box-shadow: ${R.sh}`;
    const on = `background: ${t.card}; color: ${t.text}`, off = `background: transparent; color: ${t.sub}`;
    const seg = (cls, a, b, la, lb, isA) => `<div role="group" style="display: flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${t.field}">
        <button class="${cls}" data-v="${a}" style="min-height: 36px; padding: 0 16px; border: 0; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; ${isA ? on : off}">${esc(la)}</button>
        <button class="${cls}" data-v="${b}" style="min-height: 36px; padding: 0 16px; border: 0; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; ${isA ? off : on}">${esc(lb)}</button></div>`;
    const slider = (name, label, val, min, max, step, shown, extra = "") => `<label style="display: flex; flex-direction: column; gap: 8px">
        <span style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 500; color: ${t.text}">${esc(label)}<span style="color: ${t.sub}">${esc(shown)}</span></span>
        <input type="range" data-opt="${name}" min="${min}" max="${max}" step="${step}" value="${val}" ${extra} style="accent-color: ${t.text}"></label>`;
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join("/");
    const relLbl = Math.abs(o.relief) < 0.025 ? this._t("s_relief_none")
      : `${this._t(o.relief < 0 ? "s_relief_in" : "s_relief_out")} ${Math.round(Math.abs(o.relief) * 100)}%`;
    const bOn = Number(o.border_width) > 0;
    const bw = bOn ? Number(o.border_width) : (this._lastBw || 2);
    const pl = langOf(hass).startsWith("pl");
    const colorRow = (key, label, d) => `<div style="display: flex; align-items: center; gap: 14px">
        <span style="width: 44px; height: 44px; border-radius: 13px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${o[key]}; color: ${t.card}">${svgRaw(d, 20)}</span>
        <span style="flex: 1; display: flex; flex-direction: column; gap: 2px">
          <span style="font-size: 15px; font-weight: 600; color: ${t.text}">${esc(label)}</span>
          <span style="font-size: 13px; color: ${t.sub}; font-family: ui-monospace, Menlo, monospace">${o[key]} · ${rgb(o[key])}</span></span>
        <input type="color" data-opt="${key}" value="${o[key]}" aria-label="${esc(label)}" style="width: 56px; height: 44px; border-radius: 12px"></div>`;

    const settings = `<section aria-label="${esc(this._t("s_title"))}" style="${sec}; padding: 24px; display: flex; flex-direction: column; gap: 18px">
      <div style="display: flex; flex-direction: column; gap: 3px">
        <h2 style="margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(this._t("s_title"))}</h2>
        <div style="font-size: 13px; color: ${t.sub}">${esc(this._t("s_sub"))}</div></div>
      <div style="height: 4px; border-radius: 2px; background: ${t.rule}"></div>
      <div class="lbl" style="color: ${t.sub}">${esc(this._t("s_colors"))}</div>
      ${colorRow("color_alarm", this._t("s_alarm"), SVG_ALERT)}
      ${colorRow("color_warning", this._t("s_warning"), SVG_WARN)}
      ${colorRow("color_info", this._t("s_info"), SVG_INFO)}
      ${colorRow("color_reminder", this._t("s_reminder"), SVG_BELL_R)}
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        ${PRESETS.map((p, i) => {
          const act = p.a.toLowerCase() === o.color_alarm.toLowerCase() && p.w.toLowerCase() === o.color_warning.toLowerCase()
            && p.i.toLowerCase() === String(o.color_info).toLowerCase()
            && p.r.toLowerCase() === String(o.color_reminder).toLowerCase();
          const nm = (pl ? p.name : p.en) + (p.def ? ` (${this._t("s_default")})` : "");
          return `<button class="preset" data-i="${i}" style="min-height: 40px; padding: 0 12px 0 8px; border: 0; border-radius: 999px; display: flex; align-items: center; gap: 6px; cursor: pointer; background: ${act ? t.text : t.field}; color: ${act ? t.card : t.text}; font-size: 12px; font-weight: 600">
            <span style="width: 16px; height: 16px; border-radius: 8px; background: ${p.a}"></span><span style="width: 16px; height: 16px; border-radius: 8px; background: ${p.w}"></span><span style="width: 16px; height: 16px; border-radius: 8px; background: ${p.i}"></span><span style="width: 16px; height: 16px; border-radius: 8px; background: ${p.r}"></span>${esc(nm)}</button>`;
        }).join("")}
      </div>
      <div style="height: 1px; background: ${t.divider}"></div>
      <div class="lbl" style="color: ${t.sub}">${esc(this._t("s_look"))}</div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span style="font-size: 14px; font-weight: 500; color: ${t.text}">${esc(this._t("s_theme"))}</span>
        ${seg("theme", "dark", "light", this._t("s_dark"), this._t("s_light"), o.theme !== "light")}</div>
      ${slider("relief", this._t("s_relief"), o.relief, -1, 1, 0.05, relLbl)}
      <span style="display: flex; justify-content: space-between; font-size: 11px; color: ${t.sub}; margin-top: -10px"><span>${esc(this._t("s_relief_in"))}</span><span>${esc(this._t("s_relief_none"))}</span><span>${esc(this._t("s_relief_out"))}</span></span>
      ${slider("widget_tint", this._t("s_tint"), o.widget_tint, 0.1, 0.5, 0.05, Math.round(o.widget_tint * 100) + "%")}
      <div style="height: 1px; background: ${t.divider}"></div>
      <div class="lbl" style="color: ${t.sub}">${esc(this._t("s_border_sec"))}</div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span style="font-size: 14px; font-weight: 500; color: ${t.text}">${esc(this._t("s_border"))}</span>
        ${seg("border", "off", "on", this._t("s_border_none"), this._t("s_border_on"), !bOn)}</div>
      <div style="display: flex; flex-direction: column; gap: 14px; opacity: ${bOn ? 1 : 0.4}">
        ${slider("border_width", this._t("s_border_w"), bw, 1, 8, 1, bw + " px", bOn ? "" : "disabled")}
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
          <span style="display: flex; flex-direction: column; gap: 2px">
            <span style="font-size: 14px; font-weight: 500; color: ${t.text}">${esc(this._t("s_border_c"))}</span>
            <span style="font-size: 13px; color: ${t.sub}; font-family: ui-monospace, Menlo, monospace">${o.border_color}</span></span>
          <input type="color" data-opt="border_color" value="${o.border_color}" ${bOn ? "" : "disabled"} style="width: 56px; height: 44px; border-radius: 12px"></div>
        ${slider("border_opacity", this._t("s_border_a"), o.border_opacity, 0.05, 1, 0.05, Math.round(o.border_opacity * 100) + "%", bOn ? "" : "disabled")}
      </div>
      <div style="height: 1px; background: ${t.divider}"></div>
      <div class="lbl" style="color: ${t.sub}">${esc(this._t("s_behavior"))}</div>
      ${slider("startup_grace_minutes", this._t("s_grace"), o.startup_grace_minutes, 0, 60, 1, this._t("s_min", { n: o.startup_grace_minutes }))}
      ${slider("retention_days", this._t("s_retention"), o.retention_days, 30, 1825, 5, this._t("s_days", { n: o.retention_days }))}
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 6px">
        <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}; max-width: 220px">${esc(this._t("s_note"))}</span>
        <button class="reset" style="min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.field}; color: ${t.text}">${esc(this._t("s_reset"))}</button></div>
    </section>`;

    const items = this._items || [];
    const sorted = [...items].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.name.localeCompare(b.name));
    const itemRow = (it) => {
      const c = it.enabled === false ? t.archTile : sevColor(t, it.severity);
      const bits = [this._t(`ty_${it.type}`)];
      if (it.type === "maintenance") {
        bits.push(everyText(hass, it.config.every, it.config.unit));
        if (it.next_due) bits.push(this._t("next_due", { d: fmtDate(hass, it.next_due) }));
      } else if (it.type === "automation") {
        bits.push(this._t("p_key", { k: it.config.key }));
        bits.push(this._t("p_autos", { n: (it.automations || []).length }));
        if (it.last_at) bits.push(this._t("p_last", { d: fmtDate(hass, it.last_at) }));
      } else if (it.type === "detection") {
        const so = hass.states[it.config.entity];
        const nm = so?.attributes?.friendly_name || it.config.entity;
        const c = it.config;
        bits.push(c.condition === "equals" ? `${nm} · ${so ? stateLabel(hass, so, String(c.value)) : c.value}`
          : `${nm} · ${c.condition === "above" ? ">" : "<"} ${c.value}`);
      } else if (it.matched != null) bits.push(this._t("p_matched", { n: it.matched }));
      if (it.active_events) bits.push(this._t("p_active_ev", { n: it.active_events }));
      if (it.no_ack) bits.push(this._t("p_no_ack"));
      if (!it.supervised) bits.push(this._t("p_soon"));
      if (it.enabled === false) bits.push(this._t("p_disabled"));
      return `<div class="row item" data-id="${esc(it.id)}" style="opacity: ${it.enabled === false || !it.supervised ? 0.55 : 1}">
        <div style="width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${c}; color: ${t.card}">
          <ha-icon icon="${esc(it.icon || TYPE_DEF[it.type].icon)}" style="--mdc-icon-size: 20px"></ha-icon></div>
        <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">
          <span style="font-size: 15px; font-weight: 600; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(it.name)}</span>
          <span style="font-size: 13px; color: ${t.sub}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(bits.join(" · "))}</span></div>
        ${(() => {
          if (!this._ntf || it.enabled === false) return "";
          const ch = itemChannels(this._hass, this._ntf, it);
          const ic = (icon, title) => `<ha-icon icon="${icon}" title="${esc(title)}" style="--mdc-icon-size: 16px; color: ${t.sub}"></ha-icon>`;
          const parts = [ch.push ? ic("mdi:cellphone", this._t("ch_phones_n", { n: ch.push })) : "", ch.email ? ic("mdi:email-outline", this._t("ch_email")) : "",
            ch.sirens ? ic("mdi:alarm-light-outline", this._t("ch_sirens_n", { n: ch.sirens })) : ""].filter(Boolean);
          return `<span style="display: flex; align-items: center; gap: 6px; flex-shrink: 0; opacity: ${parts.length ? 0.9 : 0.5}">${parts.length ? parts.join("") : ic("mdi:bell-off-outline", this._t("ch_none"))}</span>`;
        })()}
        <span style="width: 28px; height: 28px; border-radius: 999px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${t.pill}; color: ${t.sub}">${svgRaw(SVG_CHEV_R, 16, 2.2)}</span>
      </div>`;
    };
    const itemsSec = `<section aria-label="${esc(this._t("p_items"))}" style="${sec}; padding: 20px; display: flex; flex-direction: column">
      <header style="display: flex; align-items: center; gap: 12px">
        <div style="width: 44px; height: 44px; border-radius: 14px; background: ${t.text}; color: ${t.card}; display: flex; align-items: center; justify-content: center; flex-shrink: 0"><ha-icon icon="mdi:shield-home-outline" style="--mdc-icon-size: 22px"></ha-icon></div>
        <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
          <h2 style="margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(this._t("p_items"))}</h2>
          <div style="font-size: 13px; color: ${t.sub}">${esc(this._t("p_items_n", { n: items.length }))}</div></div>
        <button class="add" style="min-height: 44px; padding: 0 18px 0 12px; border: 0; border-radius: 999px; display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.text}; color: ${t.card}">${svgRaw(SVG_PLUS, 18, 2.4)}${esc(this._t("p_add"))}</button>
      </header>
      <div style="height: 1px; margin: 16px 0 8px; background: ${t.divider}"></div>
      ${this._items == null ? "" : sorted.length ? sorted.map(itemRow).join("")
        : `<div style="padding: 14px 0; font-size: 14px; color: ${t.sub}">${esc(this._t("p_empty"))}</div>`}
      ${this._error ? `<div style="padding: 10px 0; font-size: 13px; color: ${t.alarm}">${esc(this._error)}</div>` : ""}
    </section>`;

    this.shadowRoot.innerHTML = `<style>${PANEL_CSS}</style>
      <div class="scroller" style="height: 100vh; overflow: auto; background: ${t.page}; font-family: ${FONT}; color: ${t.text}">
        <div class="bar"><ha-menu-button></ha-menu-button>
          <span style="font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(this._t("p_title"))}</span></div>
        <div class="grid"><div class="listslot"></div>${itemsSec}${this._notifyHtml(t, sec)}${settings}</div>
      </div>`;
    const root = this.shadowRoot;
    applyMarquee(root);
    root.querySelector(".scroller").scrollTop = keepScroll;
    const mb = root.querySelector("ha-menu-button");
    mb.hass = hass; mb.narrow = this._narrow;
    if (!this._listCard) {
      this._listCard = document.createElement("lumico-sentinel-list-card");
      this._listCard.setConfig({ default_view: "active", in_panel: true });
    }
    this._listCard.hass = hass;
    root.querySelector(".listslot").appendChild(this._listCard);
    bindSirenBtns(root, hass);

    root.querySelectorAll("input[data-opt]").forEach((inp) => {
      const k = inp.dataset.opt;
      const commit = () => {
        let v = inp.type === "color" ? inp.value : parseFloat(inp.value);
        if (k === "relief" && Math.abs(v) < 0.06) v = 0;
        if (k === "border_width") this._lastBw = v;
        this._saveOpts({ [k]: v });
      };
      // range: update label live, persist on release; color: on input
      inp.addEventListener(inp.type === "range" ? "change" : "input", commit);
      if (inp.type === "range") inp.addEventListener("input", () => {
        const span = inp.previousElementSibling?.querySelector("span");
        if (!span) return;
        const v = parseFloat(inp.value);
        span.textContent = k === "relief" ? (Math.abs(v) < 0.06 ? this._t("s_relief_none") : `${this._t(v < 0 ? "s_relief_in" : "s_relief_out")} ${Math.round(Math.abs(v) * 100)}%`)
          : k === "widget_tint" || k === "border_opacity" ? Math.round(v * 100) + "%"
          : k === "border_width" ? v + " px"
          : k === "startup_grace_minutes" ? this._t("s_min", { n: v })
          : k === "retention_days" ? this._t("s_days", { n: v }) : String(v);
      });
    });
    root.querySelectorAll(".preset").forEach((b) => b.addEventListener("click", () => {
      const p = PRESETS[Number(b.dataset.i)];
      this._saveOpts({ color_alarm: p.a, color_warning: p.w, color_info: p.i, color_reminder: p.r });
    }));
    root.querySelectorAll(".theme").forEach((b) => b.addEventListener("click", () => this._saveOpts({ theme: b.dataset.v })));
    root.querySelectorAll(".border").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.v === "on") this._saveOpts({ border_width: this._lastBw || 2 });
      else { if (Number(o.border_width) > 0) this._lastBw = Number(o.border_width); this._saveOpts({ border_width: 0 }); }
    }));
    root.querySelector(".reset").addEventListener("click", () => this._resetOpts());
    this._wireNotify(root);
    root.querySelector(".add").addEventListener("click", () => this._openCreator(null));
    root.querySelectorAll(".item").forEach((r) => r.addEventListener("click", () => {
      const it = (this._items || []).find((x) => x.id === r.dataset.id);
      if (it) this._openCreator(it);
    }));
  }

  /* ---------------------------------------------------- notifications */
  _phones() {
    const svcs = Object.keys(this._hass.services?.notify || {}).filter((s) => s.startsWith("mobile_app_"));
    const slug = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    const devices = Object.values(this._hass.devices || {});
    return svcs.map((svc) => {
      const suffix = svc.slice("mobile_app_".length);
      const dev = devices.find((d) => slug(d.name) === suffix || slug(d.name_by_user) === suffix);
      const name = dev?.name_by_user || dev?.name || suffix.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      const low = (suffix + " " + (dev?.model || "")).toLowerCase();
      const icon = /watch/.test(low) ? "mdi:watch" : /echo|show/.test(low) ? "mdi:tablet-dashboard"
        : /tb_|tab|lenovo|ipad|tablet/.test(low) ? "mdi:tablet" : "mdi:cellphone";
      return { svc, name, icon };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  _saveNtf() {
    this._ntfDirty = true;
    this._render();
    clearTimeout(this._ntfT);
    this._ntfT = setTimeout(async () => {
      try {
        await this._hass.connection.sendMessagePromise({ type: `${WS}/options/set`, options: {
          notify: this._ntf.notify, push_off: this._ntf.push_off, email: this._ntf.email, digest: this._ntf.digest } });
      } catch (e) { console.error("LUMICO Sentinel notify options", e); }
      this._ntfDirty = false;
    }, 400);
  }
  _rule(sev) {
    const r = this._ntf.notify[sev] || {};
    this._ntf.notify[sev] = { push: [], critical: false, email: false, sirens: [], siren_seconds: SIREN_DEFAULT, ...r };
    return this._ntf.notify[sev];
  }
  _notifyHtml(t, sec) {
    if (!this._ntf) return "";
    const T = (k, p) => this._t(k, p);
    const SEVS = [["alarm", t.alarm], ["warning", t.warn], ["info", t.info], ["reminder", t.rem]];
    const phones = this._phones();
    const off = new Set(this._ntf.push_off);
    const neg = `background: ${t.pillOn}; color: ${t.pillOnFg}`, offS = `background: transparent; color: ${t.sub}`;
    const chip = (cls, data, on, label, dot, disabled) => `<button class="${cls}" ${data} ${disabled ? "disabled" : ""} style="min-height: 32px; padding: 0 10px; border: 0; border-radius: 999px; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; cursor: ${disabled ? "default" : "pointer"}; white-space: nowrap; ${on ? neg : offS}">${dot ? `<span style="width: 8px; height: 8px; border-radius: 4px; background: ${dot}"></span>` : ""}${esc(label)}</button>`;
    const phoneRow = (p) => {
      const active = !off.has(p.svc);
      const sevs = SEVS.filter(([sv]) => this._rule(sv).push.includes(p.svc));
      return `<div style="display: flex; flex-direction: column; gap: 8px; padding: 10px 0; border-bottom: 1px solid ${t.divider}">
        <div style="display: flex; align-items: center; gap: 12px; opacity: ${active ? 1 : 0.55}">
          <span style="width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${active ? t.text : t.archTile}; color: ${t.card}"><ha-icon icon="${p.icon}" style="--mdc-icon-size: 20px"></ha-icon></span>
          <span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
            <span style="font-size: 15px; font-weight: 600; color: ${t.text}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(p.name)}</span>
            <span style="font-size: 12px; color: ${t.sub}">${esc(active ? (sevs.length ? sevs.map(([sv]) => T(`sev_${sv}`)).join(" · ") : T("n_none")) : T("n_off"))}</span></span>
          <div role="group" style="display: flex; padding: 3px; gap: 2px; border-radius: 999px; background: ${t.field}; flex-shrink: 0">
            <button class="ph-act" data-svc="${p.svc}" data-v="1" style="min-height: 30px; padding: 0 12px; border: 0; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; ${active ? `background: ${t.card}; color: ${t.text}` : offS}">${esc(T("n_on_short"))}</button>
            <button class="ph-act" data-svc="${p.svc}" data-v="0" style="min-height: 30px; padding: 0 12px; border: 0; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; ${!active ? `background: ${t.card}; color: ${t.text}` : offS}">${esc(T("n_off_short"))}</button></div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; padding-left: 52px; opacity: ${active ? 1 : 0.4}">
          ${SEVS.map(([sv, c]) => chip("ph-sev", `data-svc="${p.svc}" data-sev="${sv}"`, this._rule(sv).push.includes(p.svc), T(`sev_${sv}`), c, !active)).join("")}
        </div></div>`;
    };
    const sirens = Object.keys(this._hass.states).filter((e) => e.startsWith("siren.")).sort();
    const sevRow = ([sv, c]) => {
      const r = this._rule(sv);
      return `<div style="display: flex; flex-direction: column; gap: 8px; padding: 10px 0; border-bottom: 1px solid ${t.divider}">
        <div style="display: flex; align-items: center; gap: 10px">
          <span style="width: 10px; height: 10px; border-radius: 5px; background: ${c}"></span>
          <span style="flex: 1; font-size: 15px; font-weight: 600; color: ${t.text}">${esc(T(`sev_${sv}`))}</span>
          <button class="n-test" data-sev="${sv}" style="min-height: 32px; padding: 0 12px; border: 0; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; background: ${t.field}; color: ${t.text}">${esc(T("n_test"))}</button></div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; padding-left: 20px">
          ${chip("n-flag", `data-sev="${sv}" data-k="critical"`, r.critical, T("n_critical"))}
          ${chip("n-flag", `data-sev="${sv}" data-k="email"`, r.email, T("n_email"))}
          ${sv === "alarm" || sv === "warning" ? sirens.map((e) => chip("n-siren", `data-sev="${sv}" data-e="${e}"`, r.sirens.includes(e), `${T("n_siren")}: ${this._hass.states[e]?.attributes?.friendly_name || e}`)).join("") : ""}
        </div>
        ${(sv === "alarm" || sv === "warning") && r.sirens.length ? `<label style="display: flex; align-items: center; gap: 8px; padding-left: 20px; font-size: 13px; color: ${t.sub}">${esc(T("n_siren_s"))}
          <input class="n-sirs" data-sev="${sv}" type="number" min="${SIREN_MIN}" max="${SIREN_MAX}" value="${clampSiren(r.siren_seconds)}" style="width: 80px; height: 34px; padding: 0 10px; border: 0; border-radius: 9px; font-size: 13px; background: ${t.field}; color: ${t.text}"></label>` : ""}
        <span class="n-res" data-sev="${sv}" style="padding-left: 20px; font-size: 12px; color: ${t.sub}"></span>
      </div>`;
    };
    const mailAccounts = Object.keys(this._hass.states).filter((e) => e.startsWith("notify.")).sort();
    const em = this._ntf.email, dg = this._ntf.digest;
    const field = `height: 40px; padding: 0 12px; border: 0; border-radius: 10px; font-size: 14px; background: ${t.field}; color: ${t.text}; width: 100%; box-sizing: border-box`;
    return `<section aria-label="${esc(T("n_title"))}" style="${sec}; padding: 20px; display: flex; flex-direction: column">
      <header style="display: flex; align-items: center; gap: 12px">
        <div style="width: 44px; height: 44px; border-radius: 14px; background: ${t.text}; color: ${t.card}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">${svg("bell", 22)}</div>
        <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
          <h2 style="margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(T("n_title"))}</h2>
          <div style="font-size: 13px; color: ${t.sub}">${esc(T("n_sub"))}</div></div>
      </header>
      <div style="height: 1px; margin: 16px 0 4px; background: ${t.divider}"></div>
      <div style="display: flex; flex-direction: column; gap: 8px; margin: 10px 0 6px">
        ${sirenBtnHtml(this._hass, t, { always: true, style: "align-self: flex-start" })}
        <span style="font-size: 12px; color: ${t.sub}">${esc(T("sirens_off_hint"))}</span></div>
      <div class="lbl" style="color: ${t.sub}; margin: 10px 0 2px">${esc(T("n_devices"))}</div>
      ${phones.length ? phones.map(phoneRow).join("") : `<div style="padding: 10px 0; font-size: 13px; color: ${t.sub}">${esc(T("n_no_phones"))}</div>`}
      <div class="lbl" style="color: ${t.sub}; margin: 18px 0 2px">${esc(T("n_by_sev"))}</div>
      ${SEVS.map(sevRow).join("")}
      <div class="lbl" style="color: ${t.sub}; margin: 18px 0 8px">${esc(T("n_email"))}</div>
      <div style="display: flex; flex-direction: column; gap: 8px">
        <select class="n-acc" style="${field}">
          <option value="" ${!em.account ? "selected" : ""}>—</option>
          ${mailAccounts.map((a) => `<option value="${a}" ${em.account === a ? "selected" : ""}>${esc(this._hass.states[a]?.attributes?.friendly_name || a)}</option>`).join("")}</select>
        <input class="n-rcp" placeholder="${esc(T("n_recipients"))}" value="${esc(em.recipients)}" style="${field}"></div>
      <div class="lbl" style="color: ${t.sub}; margin: 18px 0 8px">${esc(T("n_digest"))}</div>
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
        ${chip("dg-flag", `data-k="enabled"`, dg.enabled, T("n_digest_on"))}
        <input class="dg-time" type="time" value="${esc(dg.time)}" style="${field}; width: 110px; height: 32px; color-scheme: ${this._opts.theme === "light" ? "light" : "dark"}">
        ${chip("dg-flag", `data-k="email"`, dg.email, T("n_email"))}
        ${phones.map((p) => chip("dg-ph", `data-svc="${p.svc}"`, dg.push.includes(p.svc), p.name)).join("")}
      </div>
      <span style="margin-top: 8px; font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T("n_digest_d"))}</span>
    </section>`;
  }
  _wireNotify(root) {
    if (!this._ntf) return;
    const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
    root.querySelectorAll(".ph-act").forEach((b) => b.addEventListener("click", () => {
      const on = b.dataset.v === "1";
      this._ntf.push_off = on ? this._ntf.push_off.filter((x) => x !== b.dataset.svc) : [...new Set([...this._ntf.push_off, b.dataset.svc])];
      this._saveNtf();
    }));
    root.querySelectorAll(".ph-sev").forEach((b) => b.addEventListener("click", () => {
      const r = this._rule(b.dataset.sev); r.push = toggle(r.push, b.dataset.svc); this._saveNtf();
    }));
    root.querySelectorAll(".n-flag").forEach((b) => b.addEventListener("click", () => {
      const r = this._rule(b.dataset.sev); r[b.dataset.k] = !r[b.dataset.k]; this._saveNtf();
    }));
    root.querySelectorAll(".n-siren").forEach((b) => b.addEventListener("click", () => {
      const r = this._rule(b.dataset.sev); r.sirens = toggle(r.sirens, b.dataset.e); this._saveNtf();
    }));
    root.querySelectorAll(".n-sirs").forEach((i) => i.addEventListener("change", () => {
      const v = clampSiren(i.value); i.value = v; this._rule(i.dataset.sev).siren_seconds = v; this._saveNtf();
    }));
    root.querySelectorAll(".n-test").forEach((b) => b.addEventListener("click", async () => {
      const out = root.querySelector(`.n-res[data-sev="${b.dataset.sev}"]`);
      out.textContent = "…";
      try {
        const r = await this._hass.connection.sendMessagePromise({ type: `${WS}/notify/test`, severity: b.dataset.sev });
        const names = this._phones().filter((p) => r.push.includes(p.svc)).map((p) => p.name);
        out.textContent = this._t("n_test_done", { list: [...names, ...(r.email ? [this._t("n_email")] : [])].join(", ") || this._t("n_test_none") });
      } catch (e) { out.textContent = e.message || String(e); }
    }));
    root.querySelector(".n-acc")?.addEventListener("change", (e) => { this._ntf.email.account = e.target.value; this._saveNtf(); });
    root.querySelector(".n-rcp")?.addEventListener("change", (e) => { this._ntf.email.recipients = e.target.value.trim(); this._saveNtf(); });
    root.querySelectorAll(".dg-flag").forEach((b) => b.addEventListener("click", () => {
      this._ntf.digest[b.dataset.k] = !this._ntf.digest[b.dataset.k]; this._saveNtf();
    }));
    root.querySelector(".dg-time")?.addEventListener("change", (e) => { if (e.target.value) { this._ntf.digest.time = e.target.value; this._saveNtf(); } });
    root.querySelectorAll(".dg-ph").forEach((b) => b.addEventListener("click", () => {
      this._ntf.digest.push = toggle(this._ntf.digest.push, b.dataset.svc); this._saveNtf();
    }));
  }

  _openCreator(item) {
    openCreator(this._hass, this._opts, item, () => this._loadItems(), this._ntf);
  }
}
customElements.get("lumico-sentinel-panel") || customElements.define("lumico-sentinel-panel", LumicoSentinelPanel);

/* -------------------------------------------------------------- creator */
const DOMAIN_STATES = {
  binary_sensor: ["on", "off"], switch: ["on", "off"], light: ["on", "off"], fan: ["on", "off"],
  input_boolean: ["on", "off"], automation: ["on", "off"], siren: ["on", "off"], remote: ["on", "off"],
  cover: ["open", "closed", "opening", "closing"], valve: ["open", "closed", "opening", "closing"],
  lock: ["locked", "unlocked", "locking", "unlocking", "open", "jammed"],
  person: ["home", "not_home"], device_tracker: ["home", "not_home"],
  alarm_control_panel: ["disarmed", "armed_home", "armed_away", "armed_night", "armed_vacation", "arming", "pending", "triggered"],
  media_player: ["on", "off", "playing", "paused", "idle", "standby"],
  vacuum: ["cleaning", "docked", "returning", "idle", "paused", "error"],
  climate: ["off", "heat", "cool", "heat_cool", "auto", "dry", "fan_only"],
  water_heater: ["off", "eco", "electric", "gas", "heat_pump", "high_demand", "performance"],
};
function stateOptions(so) {
  if (Array.isArray(so.attributes?.options) && so.attributes.options.length) return so.attributes.options.map(String);
  const d = so.entity_id.split(".")[0];
  return DOMAIN_STATES[d] ? [...DOMAIN_STATES[d]] : null;
}
function stateLabel(hass, so, value) {
  try { if (typeof hass.formatEntityState === "function") return hass.formatEntityState(so, value); } catch (_) {}
  return value;
}

/** Effective notification channels of an item: severity rule limited by the item's choice. */
function itemChannels(hass, ntf, it) {
  const pref = it.notify || "default";
  const allow = pref === "off" ? { push: false, email: false, sirens: false }
    : typeof pref === "object" ? { push: pref.push !== false, email: pref.email !== false, sirens: pref.sirens !== false }
    : { push: true, email: true, sirens: true };
  const rule = (ntf?.notify || {})[it.severity] || {};
  const off = new Set(ntf?.push_off || []);
  const phones = (rule.push || []).filter((s) => !off.has(s) && hass.services?.notify?.[s]);
  return {
    allow,
    push: allow.push ? phones.length : 0,
    email: allow.email && !!rule.email && !!ntf?.email?.account && !!ntf?.email?.recipients,
    sirens: allow.sirens ? (rule.sirens || []).length : 0,
  };
}

function openCreator(hass, opts, item, onSaved, ntf) {
  const o = { ...OPT_DEFAULTS, ...opts };
  const t = theme(o);
  t.field = KREATOR_FIELD[o.theme === "light" ? "light" : "dark"];
  const R = relief(o);
  const T = (k, p) => tr(hass, k, p);
  const editing = !!item;
  const st = editing
    ? { step: 2, ...JSON.parse(JSON.stringify(item)) }
    : { step: 1, type: null, name: "", icon: "", severity: "warning", tap_action: { action: "more-info" }, enabled: true, no_ack: false, notify: "off", config: {} };
  st.config = { ...(TYPE_DEF[st.type]?.config || {}), ...st.config };
  let confirmDelete = false, error = "";

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  const close = () => { host.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);

  const field = `height: 46px; padding: 0 14px; border: 0; border-radius: 12px; font-size: 15px; background: ${t.field}; color: ${t.text}; width: 100%; box-sizing: border-box`;
  const sel = `height: 46px; padding: 0 12px; border: 0; border-radius: 12px; font-size: 15px; background: ${t.field}; color: ${t.text}; width: 100%`;
  const lab = (txt) => `<span style="font-size: 12px; font-weight: 600; color: ${t.sub}">${esc(txt)}</span>`;
  const on = `background: ${t.card}; color: ${t.text}`, off = `background: transparent; color: ${t.sub}`;

  const forms = []; // HA form fields (icon picker)
  const pickers = []; // own entity pickers
  const entPicker = (id, filter, get, set) => { pickers.push({ id, filter, get, set }); return `<div class="ep" id="${id}"></div>`; };
  const haField = (id, schema, get, set) => { forms.push({ id, schema, get, set }); return `<div class="haf" id="${id}"></div>`; };

  function typeForm() {
    const c = st.config;
    if (st.type === "battery") {
      return `<div style="display: flex; gap: 10px">
          <label style="flex: 1; display: flex; flex-direction: column; gap: 6px">${lab(T("k_entities"))}
            <select class="cfg" data-k="mode" style="${sel}">
              <option value="auto" ${c.mode !== "selected" ? "selected" : ""}>${esc(T("k_bat_auto"))}</option>
              <option value="selected" ${c.mode === "selected" ? "selected" : ""}>${esc(T("k_bat_sel"))}</option></select></label>
          <label style="width: 110px; display: flex; flex-direction: column; gap: 6px">${lab(T("k_threshold"))}
            <input class="cfg" data-k="threshold" data-num="1" type="number" min="1" max="99" value="${c.threshold}" style="${field}"></label></div>
        ${c.mode === "selected"
          ? `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_entities"))}${entPicker("f-ent", (s) => s.attributes.device_class === "battery", () => c.entities || [], (v) => { c.entities = v; })}</div>`
          : `<label style="display: flex; align-items: center; gap: 10px; font-size: 14px; color: ${t.text}; cursor: pointer">
               <input class="cfg" data-k="skip_mobile" type="checkbox" ${c.skip_mobile !== false ? "checked" : ""} style="width: 18px; height: 18px; accent-color: ${t.text}">${esc(T("k_skip_mobile"))}</label>
             <div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_exclude"))}
             ${entPicker("f-exc", (s) => s.entity_id.startsWith("sensor.") && s.attributes.device_class === "battery", () => c.exclude || [], (v) => { c.exclude = v; })}</div>`}`;
    }
    if (st.type === "offline") {
      return `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_entities"))}
          ${entPicker("f-ent", () => true, () => c.entities || [], (v) => { c.entities = v; })}</div>
        <label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_after_min"))}
          <input class="cfg" data-k="minutes" data-num="1" type="number" min="1" value="${c.minutes}" style="${field}; width: 130px"></label>
        <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer">
          <input class="cfg" data-k="count_unknown" type="checkbox" ${c.count_unknown ? "checked" : ""} style="width: 18px; height: 18px; margin: 1px 0 0; flex-shrink: 0; accent-color: ${t.text}">
          <span style="display: flex; flex-direction: column; gap: 2px">
            <span style="font-size: 14px; color: ${t.text}">${esc(T("k_count_unknown"))}</span>
            <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T("k_count_unknown_d"))}</span></span></label>`;
    }
    if (st.type === "safety") {
      const dcs = c.device_classes || [];
      return `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_classes"))}
          <div role="group" style="display: flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${t.field}">
          ${["moisture", "smoke", "gas", "carbon_monoxide"].map((dc) => `<button class="dc" data-v="${dc}" style="flex: 1; min-height: 40px; border: 0; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; ${dcs.includes(dc) ? `background: ${t.pillOn}; color: ${t.pillOnFg}` : off}">${esc(T(`dc_${dc}`))}</button>`).join("")}
          </div></div>
        <div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_exclude"))}
        ${entPicker("f-exc", (s) => s.entity_id.startsWith("binary_sensor.") && ["moisture", "smoke", "gas", "carbon_monoxide"].includes(s.attributes.device_class), () => c.exclude || [], (v) => { c.exclude = v; })}</div>
        <label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_contact"))}
          <input class="cfg" data-k="offline_minutes" data-num="1" type="number" min="0" value="${c.offline_minutes}" style="${field}; width: 130px"></label>`;
    }
    if (st.type === "detection") {
      const win = !!(c.window_from && c.window_to);
      const so = c.entity ? hass.states[c.entity] : null;
      const opts = so ? stateOptions(so) : null;
      // Text states (on/off, open/closed, …) can only be compared with "equals".
      const textOnly = !!so && !!opts && isNaN(parseFloat(so.state)) && opts.every((v) => isNaN(parseFloat(v)));
      if (textOnly && c.condition !== "equals") c.condition = "equals";
      const conds = textOnly ? ["equals"] : ["equals", "above", "below"];
      if (opts && c.condition === "equals" && c.value !== "" && c.value != null && !opts.includes(String(c.value))) opts.push(String(c.value));
      const valueField = c.condition === "equals" && opts
        ? `<select class="cfg" data-k="value" style="${sel}">
            ${c.value === "" || c.value == null ? `<option value="" selected disabled>—</option>` : ""}
            ${opts.map((v) => `<option value="${esc(v)}" ${String(c.value) === v ? "selected" : ""}>${esc(stateLabel(hass, so, v))}</option>`).join("")}</select>`
        : `<input class="cfg" data-k="value" value="${esc(c.value ?? "")}" style="${field}">`;
      return `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_entity"))}
          ${entPicker("f-ent", () => true, () => (c.entity ? [c.entity] : []), (v) => {
            c.entity = v[v.length - 1] || "";
            const ns = hass.states[c.entity];
            const no = ns ? stateOptions(ns) : null;
            if (no && c.condition === "equals" && !no.includes(String(c.value))) c.value = "";
            render();
          })}
          ${so ? `<span style="font-size: 12px; color: ${t.sub}">${esc(T("k_now", { s: `${stateLabel(hass, so, so.state)} (${so.state})` }))}</span>` : ""}</div>
        <div style="display: flex; gap: 10px">
          <label style="flex: 1; display: flex; flex-direction: column; gap: 6px">${lab(T("k_cond"))}
            <select class="cfg" data-k="condition" style="${sel}">
              ${conds.map((k) => `<option value="${k}" ${c.condition === k ? "selected" : ""}>${esc(T(`cond_${k}`))}</option>`).join("")}</select></label>
          <label style="width: ${c.condition === "equals" && opts ? "150px" : "100px"}; display: flex; flex-direction: column; gap: 6px">${lab(T("k_value"))}
            ${valueField}</label>
          <label style="width: 100px; display: flex; flex-direction: column; gap: 6px">${lab(T("k_for"))}
            <input class="cfg" data-k="for_minutes" data-num="1" type="number" min="0" value="${c.for_minutes || 0}" style="${field}"></label></div>
        <label style="display: flex; align-items: center; gap: 10px; font-size: 14px; color: ${t.text}; cursor: pointer">
          <input class="winon" type="checkbox" ${win ? "checked" : ""} style="width: 18px; height: 18px; accent-color: ${t.text}">${esc(T("k_window"))}</label>
        ${win ? `<div style="display: flex; gap: 10px; align-items: center">
          <span style="font-size: 13px; color: ${t.sub}">${esc(T("k_from"))}</span>
          <input class="cfg" data-k="window_from" type="time" value="${esc(c.window_from)}" style="${field}; width: 130px; color-scheme: ${o.theme === "light" ? "light" : "dark"}">
          <span style="font-size: 13px; color: ${t.sub}">${esc(T("k_to"))}</span>
          <input class="cfg" data-k="window_to" type="time" value="${esc(c.window_to)}" style="${field}; width: 130px; color-scheme: ${o.theme === "light" ? "light" : "dark"}"></div>` : ""}`;
    }
    if (st.type === "automation") {
      const autos = editing ? (item.automations || []) : [];
      return `<label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_key"))}
          <input class="akey" value="${esc(c.key || "")}" spellcheck="false" style="${field}; font-family: ui-monospace, Menlo, monospace">
          <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T("k_key_d"))}</span></label>
        <div style="display: flex; flex-direction: column; gap: 6px">
          <div style="display: flex; align-items: center; justify-content: space-between">${lab(T("k_snippet"))}
            <button class="copy" style="min-height: 32px; padding: 0 12px; border: 0; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; background: ${t.field}; color: ${t.text}">${esc(T("k_copy"))}</button></div>
          <div class="snip" style="padding: 12px 14px; border-radius: 12px; background: ${t.field}; color: ${t.text}; font-size: 13px; line-height: 1.6">${snippet(c.key)}</div></div>
        ${editing ? `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_used_by"))}
          ${autos.length ? autos.map((a) => `<a class="autolink" href="${a.id ? `/config/automation/edit/${encodeURIComponent(a.id)}` : "/config/automation/dashboard"}" style="min-height: 40px; padding: 0 12px; border-radius: 10px; display: flex; align-items: center; gap: 10px; background: ${t.field}; color: ${t.text}; font-size: 14px">
              <ha-icon icon="mdi:robot-outline" style="--mdc-icon-size: 18px; color: ${t.sub}"></ha-icon>${esc(a.name || a.entity_id)}</a>`).join("")
            : `<span style="font-size: 13px; color: ${t.sub}">${esc(T("k_used_none"))}</span>`}</div>` : ""}`;
    }
    if (st.type === "maintenance") {
      const fixed = c.mode === "fixed";
      const n = Math.max(1, parseInt(c.every, 10) || 1);
      const next = maintPreview(c);
      return `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_mode"))}
          <div role="group" style="display: flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${t.field}">
            <button class="mode" data-v="from_done" style="flex: 1; min-height: 40px; border: 0; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; ${!fixed ? on : off}">${esc(T("mode_from_done"))}</button>
            <button class="mode" data-v="fixed" style="flex: 1; min-height: 40px; border: 0; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; ${fixed ? on : off}">${esc(T("mode_fixed"))}</button></div>
          <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T(fixed ? "help_fixed" : "help_from_done"))}</span></div>
        <div style="display: flex; gap: 10px">
          <label style="width: 110px; display: flex; flex-direction: column; gap: 6px">${lab(T("k_every"))}
            <input class="cfg" data-k="every" data-num="1" data-live="1" type="number" min="1" value="${n}" style="${field}"></label>
          <label style="flex: 1; display: flex; flex-direction: column; gap: 6px">${lab(T("k_unit"))}
            <select class="cfg" data-k="unit" style="${sel}">
              ${["hr", "dy", "wk", "mo", "yr"].map((u) => `<option value="${u}" ${c.unit === u ? "selected" : ""}>${esc(unitForm(hass, n, u))}</option>`).join("")}</select></label></div>
        ${fixed ? `<label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_start"))}
          <input class="cfg" data-k="start" data-live="1" type="date" value="${esc(c.start || new Date().toISOString().slice(0, 10))}" style="${field}; color-scheme: ${o.theme === "light" ? "light" : "dark"}"></label>` : ""}
        <div style="padding: 12px 14px; border-radius: 12px; display: flex; align-items: center; gap: 10px; background: ${t.field}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${t.sub}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4"></path><path d="M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18"></path></svg>
          <span class="preview" style="font-size: 14px; color: ${t.text}"><b style="font-weight: 600">${esc(everyText(hass, n, c.unit))}</b> · ${esc(T(editing && item.next_due ? "next_due" : fixed ? "next_due" : "first_due", { d: next }))}</span></div>`;
    }
    return "";
  }

  function snippet(key) {
    const k = `<code style="font-family: ui-monospace, Menlo, monospace; padding: 1px 6px; border-radius: 6px; background: ${t.card}">${esc(key || "…")}</code>`;
    return `${esc(T("k_how_raise"))} ${k}<br>${esc(T("k_how_clear"))} ${k}`;
  }
  const slug = (txt) => String(txt || "").toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => ({ ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" }[ch]))
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64);
  let keyTouched = editing;

  function maintPreview(c) {
    if (editing && item.next_due && c.mode === item.config.mode && String(c.every) === String(item.config.every)
        && c.unit === item.config.unit && (c.start || null) === (item.config.start || null)) {
      return fmtDate(hass, item.next_due);
    }
    const n = Math.max(1, parseInt(c.every, 10) || 1);
    const add = (d, k) => {
      const r = new Date(d.getTime());
      if (c.unit === "hr") r.setHours(r.getHours() + k);
      else if (c.unit === "dy") r.setDate(r.getDate() + k);
      else if (c.unit === "wk") r.setDate(r.getDate() + 7 * k);
      else {
        const months = c.unit === "mo" ? k : 12 * k, day = r.getDate();
        r.setDate(1); r.setMonth(r.getMonth() + months);
        r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
      }
      return r;
    };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let next;
    if (c.mode === "fixed") {
      const [y, m, d] = (c.start || today.toISOString().slice(0, 10)).split("-").map(Number);
      const st0 = new Date(y, m - 1, d);
      let k = 0; next = st0;
      while (next < today && k < 5000) { k++; next = add(st0, n * k); }
    } else next = add(new Date(), n);
    return fmtDate(hass, next.toISOString());
  }

  function mountPicker(pk) {
    const box = root.getElementById(pk.id);
    if (!box) return;
    let q = "";
    const nameOf = (eid) => hass.states[eid]?.attributes?.friendly_name || eid;
    const draw = (focus) => {
      const sel = pk.get();
      const ql = q.trim().toLowerCase();
      const matches = ql.length < 1 ? [] : Object.values(hass.states)
        .filter((s) => !sel.includes(s.entity_id) && pk.filter(s))
        .filter((s) => s.entity_id.toLowerCase().includes(ql) || String(s.attributes.friendly_name || "").toLowerCase().includes(ql))
        .slice(0, 8);
      box.innerHTML = `
        ${sel.length ? `<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px">${sel.map((eid) => `
          <span style="display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 32px; padding: 0 4px 0 12px; border-radius: 999px; background: ${t.field}; color: ${t.text}; font-size: 13px">
            <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis" class="mq">${esc(nameOf(eid))}</span>
            <button class="rm" data-e="${esc(eid)}" aria-label="×" style="width: 24px; height: 24px; border: 0; border-radius: 12px; padding: 0; cursor: pointer; background: ${t.card}; color: ${t.sub}; font-size: 14px; line-height: 1">×</button></span>`).join("")}</div>` : ""}
        <input class="q" placeholder="${esc(T("k_search"))}" value="${esc(q)}" style="${field}">
        ${matches.length ? `<div style="margin-top: 6px; padding: 6px; border-radius: 12px; background: ${t.field}; display: flex; flex-direction: column">${matches.map((s) => `
          <button class="pick" data-e="${esc(s.entity_id)}" style="min-height: 44px; padding: 4px 10px; border: 0; border-radius: 9px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; cursor: pointer; text-align: left; background: transparent; color: ${t.text}">
            <span style="font-size: 14px; font-weight: 500">${esc(s.attributes.friendly_name || s.entity_id)}</span>
            <span style="font-size: 12px; color: ${t.sub}; font-family: ui-monospace, Menlo, monospace">${esc(s.entity_id)}</span></button>`).join("")}</div>` : ""}`;
      const inp = box.querySelector(".q");
      inp.addEventListener("input", () => { q = inp.value; draw(true); });
      if (focus) { inp.focus(); inp.setSelectionRange(q.length, q.length); }
      box.querySelectorAll(".pick").forEach((b) => b.addEventListener("click", () => { pk.set([...pk.get(), b.dataset.e]); q = ""; draw(true); }));
      box.querySelectorAll(".rm").forEach((b) => b.addEventListener("click", () => { pk.set(pk.get().filter((x) => x !== b.dataset.e)); draw(false); }));
    };
    draw(false);
  }

  function render() {
    forms.length = 0;
    pickers.length = 0;
    const sevC = sevColor(t, st.severity);
    const step1 = st.step === 1;
    const sub = step1 ? T("k_step1") : T("k_step2", { type: T(`ty_${st.type}`).toLowerCase() });
    const body = step1 ? `
      <div style="font-size: 14px; color: ${t.sub}">${esc(T("k_what"))}</div>
      <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">
        ${TYPE_ORDER.map((ty) => {
          const d = TYPE_DEF[ty];
          return `<button class="ty" data-v="${ty}" ${d.soon ? "disabled" : ""} style="min-height: 112px; padding: 14px; border: 0; border-radius: 16px; background: ${t.field}; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; cursor: ${d.soon ? "default" : "pointer"}; text-align: left; opacity: ${d.soon ? 0.5 : 1}; position: relative">
            <span style="width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: ${t.text}; color: ${t.card}"><ha-icon icon="${d.icon}" style="--mdc-icon-size: 18px"></ha-icon></span>
            <span style="font-size: 15px; font-weight: 600; color: ${t.text}">${esc(T(`ty_${ty}`))}</span>
            <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T(`ty_${ty}_d`))}</span>
            ${d.soon ? `<span style="position: absolute; top: 12px; right: 12px; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: ${t.card}; color: ${t.sub}">${esc(T("p_soon"))}</span>` : ""}
          </button>`;
        }).join("")}
      </div>` : `
      <div style="display: flex; flex-direction: column; gap: 16px">
        <label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_name"))}
          <input class="name" value="${esc(st.name)}" style="${field}"></label>
        <div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_icon"))}
          <div style="display: flex; align-items: center; gap: 12px">
            <span class="icotile" style="width: 46px; height: 46px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${sevC}; color: ${t.card}"><ha-icon icon="${esc(st.icon)}" style="--mdc-icon-size: 22px"></ha-icon></span>
            <div style="flex: 1; min-width: 0">${haField("f-icon", [{ name: "icon", selector: { icon: {} } }], () => ({ icon: st.icon }), (v) => { st.icon = v.icon || TYPE_DEF[st.type].icon; root.querySelector(".icotile ha-icon")?.setAttribute("icon", st.icon); })}</div>
          </div></div>
        <div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_sev"))}
          <div role="group" style="display: flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${t.field}">
          ${[["reminder", t.rem], ["info", t.info], ["warning", t.warn], ["alarm", t.alarm]].map(([id, dot]) => `<button class="sev" data-v="${id}" style="flex: 1; min-height: 40px; border: 0; border-radius: 9px; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 0 4px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; ${st.severity === id ? on : off}">
            <span style="width: 10px; height: 10px; border-radius: 5px; background: ${dot}"></span>${esc(T(`sev_${id}`))}</button>`).join("")}
          </div></div>
        ${typeForm()}
        <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer">
          <input class="noack" type="checkbox" ${st.no_ack ? "checked" : ""} style="width: 18px; height: 18px; margin: 1px 0 0; flex-shrink: 0; accent-color: ${t.text}">
          <span style="display: flex; flex-direction: column; gap: 2px">
            <span style="font-size: 14px; color: ${t.text}">${esc(T("k_no_ack"))}</span>
            <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(T("k_no_ack_d"))}</span></span></label>
        ${(() => {
          const ch = itemChannels(hass, ntf, st);
          const rule = (ntf?.notify || {})[st.severity] || {};
          const chip = (k, icon, label, avail) => `<button class="nch" data-k="${k}" style="flex: 1; min-height: 40px; border: 0; border-radius: 9px; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 600; cursor: pointer; ${ch.allow[k] ? `background: ${t.pillOn}; color: ${t.pillOnFg}` : off}; opacity: ${avail ? 1 : 0.5}"><ha-icon icon="${icon}" style="--mdc-icon-size: 16px"></ha-icon>${esc(label)}</button>`;
          const now = [ch.push ? T("ch_phones_n", { n: ch.push }) : "", ch.email ? T("ch_email") : "", ch.sirens ? T("ch_sirens_n", { n: ch.sirens }) : ""].filter(Boolean);
          const sirensOk = st.severity === "alarm" || st.severity === "warning";
          const off2 = new Set(ntf?.push_off || []);
          const avail = {
            push: (rule.push || []).some((x) => !off2.has(x)),
            email: !!rule.email && !!ntf?.email?.account && !!ntf?.email?.recipients,
            sirens: sirensOk && (rule.sirens || []).length > 0,
          };
          const missing = [ch.allow.push && !avail.push ? T("ch_phones") : "", ch.allow.email && !avail.email ? T("ch_email") : "",
            sirensOk && ch.allow.sirens && !avail.sirens ? T("ch_sirens") : ""].filter(Boolean);
          return `<div style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_channels"))}
            <div role="group" style="display: flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${t.field}">
              ${chip("push", "mdi:cellphone", T("ch_phones"), avail.push)}
              ${chip("email", "mdi:email-outline", T("ch_email"), avail.email)}
              ${sirensOk ? chip("sirens", "mdi:alarm-light-outline", T("ch_sirens"), avail.sirens) : ""}
            </div>
            <span style="font-size: 12px; line-height: 1.4; color: ${t.sub}">${esc(now.length ? T("ch_now", { list: now.join(", ") }) : T("ch_none"))}</span>
            ${missing.length ? `<button class="gontf" style="align-self: flex-start; padding: 0; border: 0; background: none; cursor: pointer; text-align: left; font-family: inherit; font-size: 12px; line-height: 1.4; color: ${t.warn}">${esc(T("ch_missing", { list: missing.join(", "), sev: T(`sev_${st.severity}`) }))} →</button>` : ""}</div>`;
        })()}
        <label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_tap"))}
          <select class="tap" style="${sel}">
            <option value="more-info" ${st.tap_action.action === "more-info" ? "selected" : ""}>${esc(T("tap_more"))}</option>
            <option value="navigate" ${st.tap_action.action === "navigate" ? "selected" : ""}>${esc(T("tap_nav"))}</option>
            <option value="none" ${st.tap_action.action === "none" ? "selected" : ""}>${esc(T("tap_none"))}</option></select></label>
        ${st.tap_action.action === "navigate" ? `<label style="display: flex; flex-direction: column; gap: 6px">${lab(T("k_nav_path"))}
          <input class="navpath" placeholder="/dashboard-smarthome/..." value="${esc(st.tap_action.navigation_path || "")}" style="${field}"></label>` : ""}
        ${editing ? `<label style="display: flex; align-items: center; gap: 10px; font-size: 14px; color: ${t.text}; cursor: pointer">
          <input class="enabled" type="checkbox" ${st.enabled !== false ? "checked" : ""} style="width: 18px; height: 18px; accent-color: ${t.text}">${esc(T("k_enabled"))}</label>` : ""}
        ${error ? `<div style="font-size: 13px; color: ${t.alarm}">${esc(error)}</div>` : ""}
        <div style="display: flex; justify-content: space-between; gap: 10px; padding-top: 4px">
          ${editing
            ? `<button class="del" style="min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; font-size: 14px; font-weight: 600; cursor: pointer; background: ${confirmDelete ? t.alarm : t.field}; color: ${confirmDelete ? t.card : t.text}">${esc(T(confirmDelete ? "k_delete_q" : "k_delete"))}</button>`
            : `<button class="back" style="min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.field}; color: ${t.text}">${esc(T("k_back"))}</button>`}
          <button class="save" style="min-height: 44px; padding: 0 22px; border: 0; border-radius: 999px; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.text}; color: ${t.card}">${esc(T(editing ? "k_save" : "k_create"))}</button>
        </div>
      </div>`;
    const keep = root.querySelector(".overlay")?.scrollTop || 0;
    root.innerHTML = `<style>${BASE_CSS}
        input, select { font-family: inherit; outline: none; }
        .overlay { position: fixed; inset: 0; z-index: 9999; overflow: auto; display: flex; justify-content: center; align-items: flex-start; padding: 40px 16px; box-sizing: border-box; }
        ha-form { display: block; }
      </style>
      <div class="overlay" style="background: ${t.scrim}">
        <section role="dialog" style="width: 460px; max-width: 100%; box-sizing: border-box; padding: 24px; border-radius: 24px; border: ${border(o)}; background-color: ${t.card}; background-image: ${R.img}; box-shadow: 0 24px 60px rgba(0,0,0,0.35), ${R.sh}; display: flex; flex-direction: column; gap: 18px; font-family: ${FONT}; color: ${t.text}">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
            <div style="display: flex; flex-direction: column; gap: 3px">
              <h2 style="margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -0.01em; color: ${t.text}">${esc(T(editing ? "k_edit" : "k_new"))}</h2>
              <div style="font-size: 13px; color: ${t.sub}">${esc(sub)}</div></div>
            <div style="display: flex; gap: 6px" aria-hidden="true">
              <span style="width: 24px; height: 4px; border-radius: 2px; background: ${t.text}"></span>
              <span style="width: 24px; height: 4px; border-radius: 2px; background: ${step1 ? t.field : t.text}"></span></div>
          </div>
          <div style="height: 1px; background: ${t.divider}"></div>
          ${body}
        </section>
      </div>`;
    root.querySelector(".overlay").scrollTop = keep;
    wire();
  }

  function wire() {
    const ov = root.querySelector(".overlay");
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    root.querySelectorAll(".ty").forEach((b) => b.addEventListener("click", () => {
      const ty = b.dataset.v, d = TYPE_DEF[ty];
      if (d.soon) return;
      Object.assign(st, { step: 2, type: ty, icon: d.icon, severity: d.sev, name: T(`nm_${ty}`), config: JSON.parse(JSON.stringify(d.config)) });
      if (ty === "automation") { st.tap_action = { action: "none" }; st.config.key = slug(st.name); }
      render();
    }));
    root.querySelector(".name")?.addEventListener("input", (e) => {
      st.name = e.target.value;
      if (st.type === "automation" && !keyTouched) {
        st.config.key = slug(st.name);
        const k = root.querySelector(".akey"); if (k) k.value = st.config.key;
        const sn = root.querySelector(".snip"); if (sn) sn.innerHTML = snippet(st.config.key);
      }
    });
    root.querySelector(".akey")?.addEventListener("input", (e) => {
      keyTouched = true;
      st.config.key = slug(e.target.value) === e.target.value ? e.target.value : e.target.value.toLowerCase();
      const sn = root.querySelector(".snip"); if (sn) sn.innerHTML = snippet(st.config.key);
    });
    root.querySelector(".akey")?.addEventListener("change", (e) => { st.config.key = slug(e.target.value); e.target.value = st.config.key; });
    root.querySelector(".copy")?.addEventListener("click", async (e) => {
      try { await navigator.clipboard.writeText(st.config.key || ""); e.target.textContent = T("k_copied"); } catch (_) {}
    });
    root.querySelectorAll(".autolink").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); close(); navigate(a.getAttribute("href")); }));
    root.querySelectorAll(".sev").forEach((b) => b.addEventListener("click", () => { st.severity = b.dataset.v; render(); }));
    root.querySelectorAll(".dc").forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.v, list = st.config.device_classes || [];
      st.config.device_classes = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
      render();
    }));
    root.querySelectorAll(".cfg").forEach((inp) => {
      const k = inp.dataset.k;
      inp.addEventListener("change", () => {
        st.config[k] = inp.type === "checkbox" ? inp.checked : inp.dataset.num ? Number(inp.value) : inp.value;
        if (inp.tagName === "SELECT" || inp.dataset.live) render();
      });
    });
    root.querySelectorAll(".mode").forEach((b) => b.addEventListener("click", () => {
      st.config.mode = b.dataset.v;
      if (b.dataset.v === "fixed" && !st.config.start) st.config.start = new Date().toISOString().slice(0, 10);
      render();
    }));
    root.querySelector(".winon")?.addEventListener("change", (e) => {
      if (e.target.checked) { st.config.window_from = st.config.window_from || "20:00"; st.config.window_to = st.config.window_to || "06:00"; }
      else { st.config.window_from = null; st.config.window_to = null; }
      render();
    });
    root.querySelector(".tap")?.addEventListener("change", (e) => { st.tap_action = { ...st.tap_action, action: e.target.value }; render(); });
    root.querySelector(".navpath")?.addEventListener("input", (e) => { st.tap_action.navigation_path = e.target.value; });
    root.querySelector(".enabled")?.addEventListener("change", (e) => { st.enabled = e.target.checked; });
    root.querySelector(".noack")?.addEventListener("change", (e) => { st.no_ack = e.target.checked; });
    root.querySelector(".gontf")?.addEventListener("click", () => {
      close();
      window.dispatchEvent(new CustomEvent("lumico-sentinel-scroll-notify"));
    });
    root.querySelectorAll(".nch").forEach((b) => b.addEventListener("click", () => {
      const cur = st.notify === "off" ? { push: false, email: false, sirens: false }
        : typeof st.notify === "object" && st.notify ? { ...st.notify } : { push: true, email: true, sirens: true };
      cur[b.dataset.k] = !cur[b.dataset.k];
      st.notify = cur.push && cur.email && cur.sirens ? "default" : !cur.push && !cur.email && !cur.sirens ? "off" : cur;
      render();
    }));
    root.querySelector(".back")?.addEventListener("click", () => { st.step = 1; error = ""; render(); });
    root.querySelector(".del")?.addEventListener("click", async () => {
      if (!confirmDelete) { confirmDelete = true; render(); return; }
      await hass.connection.sendMessagePromise({ type: `${WS}/items/delete`, item_id: item.id });
      close(); onSaved();
    });
    root.querySelector(".save")?.addEventListener("click", async () => {
      const payload = {
        type: st.type, name: (st.name || "").trim() || T(`ty_${st.type}`), icon: st.icon || TYPE_DEF[st.type].icon,
        severity: st.severity, tap_action: st.tap_action.action === "navigate" ? st.tap_action : { action: st.tap_action.action },
        enabled: st.enabled !== false, no_ack: !!st.no_ack, notify: st.notify || "default", config: st.config,
      };
      if (st.type === "detection" && (!st.config.entity || String(st.config.value ?? "").trim() === "")) {
        error = T("k_err", { msg: `${T("k_entity")} / ${T("k_value")}` }); render(); return;
      }
      if (st.type === "maintenance" && st.config.mode !== "fixed") st.config.start = null;
      if (st.type === "automation") {
        st.config.key = slug(st.config.key || st.name);
        if (!st.config.key) { error = T("k_err", { msg: T("k_key") }); render(); return; }
      }
      if (editing) payload.id = item.id;
      if (st.image) payload.image = st.image;
      try {
        await hass.connection.sendMessagePromise({ type: `${WS}/items/save`, item: payload });
        close(); onSaved();
      } catch (e) { error = T("k_err", { msg: e.message || e.code || String(e) }); render(); }
    });
    pickers.forEach(mountPicker);
    if (forms.length) ensureHaForm().then(() => {
      for (const f of forms) {
        const box = root.getElementById(f.id);
        if (!box) continue;
        const el = document.createElement("ha-form");
        el.hass = hass;
        el.schema = f.schema;
        el.data = f.get();
        el.computeLabel = () => "";
        el.addEventListener("value-changed", (e) => { f.set(e.detail.value); el.data = f.get(); });
        box.appendChild(el);
      }
    });
  }
  render();
}

/* ------------------------------------------------------- alarm pop-up */
/* lumico-sentinel-popup-card: invisible on the dashboard; shows a full-screen overlay
   for unacknowledged events of the chosen severities (default: alarm). One overlay per
   page even if the card sits on several views. Acknowledge = slide; "Later" hides the
   event on this device for a while. Optional: wake the screen (Fully Kiosk) and a sound. */
const POPUP = { active: null, cards: new Set(), snoozed: new Map(), audio: null };

function popupConfig() {
  // The first connected card's config wins (normally one per dashboard).
  const card = [...POPUP.cards][0];
  return card ? card._config : null;
}

function popupPick(store, cfg) {
  const sevs = new Set(cfg.severities || ["alarm"]);
  const now = Date.now();
  return store.events.filter((e) => !e.acked && !e.no_ack && sevs.has(e.severity)
    && !(POPUP.snoozed.get(e.id) > now));
}

function popupSound(on) {
  if (!on) {
    if (POPUP.audio) { clearInterval(POPUP.audio.t); try { POPUP.audio.ctx.close(); } catch (_) {} POPUP.audio = null; }
    return;
  }
  if (POPUP.audio) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => {
      [0, 0.25, 0.5].forEach((d) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
        g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.18);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.2);
      });
    };
    beep();
    POPUP.audio = { ctx, t: setInterval(beep, 2500) };
  } catch (_) { /* audio not allowed (autoplay) — overlay still shows */ }
}

function popupUpdate(hass) {
  const cfg = popupConfig();
  const store = SentinelStore.for(hass);
  const list = cfg ? popupPick(store, cfg) : [];
  if (!list.length) {
    if (POPUP.active) { POPUP.active.close(); POPUP.active = null; }
    popupSound(false);
    return;
  }
  const ev = list[0];
  if (POPUP.active && POPUP.active.ev.id === ev.id && POPUP.active.count === ev.count && POPUP.active.more === list.length - 1) return;
  if (POPUP.active && POPUP.active.busy) return;  // acknowledgement in progress
  if (POPUP.active) POPUP.active.close();
  POPUP.active = openPopup(hass, ev, list.length - 1, cfg);
  if (cfg.wake_screen !== false && window.fully) {
    try { window.fully.turnScreenOn(); window.fully.bringToForeground?.(); } catch (_) {}
  }
  popupSound(cfg.sound !== false);
}

function openPopup(hass, ev, more, cfg) {
  const store = SentinelStore.for(hass);
  const t = theme(store.options), R = relief(store.options);
  const c = sevColor(t, ev.severity);
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  const api = { ev, count: ev.count, more, busy: false, close: () => host.remove() };
  const msg = eventMessage(hass, ev);
  const lines = [
    `<span>${esc(ev.count > 1 ? tr(hass, "occurred_n", { when: absTime(hass, ev.raised_at), n: ev.count }) : tr(hass, "occurred", { when: absTime(hass, ev.raised_at) }))}</span>`,
    ev.cleared_at ? `<span>${esc(tr(hass, "cleared", { when: absTime(hass, ev.cleared_at) }))}</span>` : "",
  ].join("");
  root.innerHTML = `<style>${BASE_CSS}
      .overlay { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box;
                 animation: lsIn .2s ease-out; }
      @keyframes lsIn { from { opacity: 0; } }
      section { width: 520px; max-width: 100%; box-sizing: border-box; padding: 28px; border-radius: 28px; display: flex; flex-direction: column; gap: 22px; font-family: ${FONT}; }
    </style>
    <div class="overlay" style="background: ${mixHex(c, "#0A0A0A", 0.28)}F2; --nz-glow: ${c}">
      <section role="alertdialog" aria-label="${esc(eventTitle(hass, ev))}" style="border: ${border(store.options)}; background-color: ${t.card}; background-image: ${R.img}; box-shadow: 0 24px 60px rgba(0,0,0,0.45), ${R.sh}; color: ${t.text}; ${dialogVars(t)}">
        <div style="display: flex; align-items: center; gap: 18px">
          <div style="width: 72px; height: 72px; border-radius: 20px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: ${c}; color: ${t.card}; animation: ${BLINK}">
            <ha-icon icon="${esc(iconOf(ev))}" style="--mdc-icon-size: 36px"></ha-icon></div>
          <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">
            <span style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ${c}">${esc(tr(hass, `prio_${ev.severity}`))}</span>
            <span style="font-size: 24px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.2">${esc(eventTitle(hass, ev))}</span>
            ${msg ? `<span style="font-size: 16px; color: ${t.sub}">${esc(msg)}</span>` : ""}
          </div></div>
        <div style="height: 4px; border-radius: 2px; background: ${t.rule}"></div>
        <div style="display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: ${t.sub}">${lines}
          ${more ? `<span style="color: ${t.text}; font-weight: 600">${esc(tr(hass, "pop_more", { n: more }))}</span>` : ""}</div>
        <lumico-sentinel-slide-confirm aria-label="${esc(tr(hass, "slide_aria"))}"></lumico-sentinel-slide-confirm>
        <div class="sirenslot"></div>
        <div style="display: flex; justify-content: center">
          <button class="later" style="min-height: 44px; padding: 0 20px; border: 0; border-radius: 999px; font-family: ${FONT}; font-size: 14px; font-weight: 600; cursor: pointer; background: ${t.pill}; color: ${t.text}">${esc(tr(hass, "pop_later", { m: cfg.snooze_minutes || 10 }))}</button></div>
      </section>
    </div>`;
  // Siren button: follows siren states while the pop-up is open (see the pop-up card's hass setter).
  api.syncSirens = (h) => {
    const sig = sirenSig(h);
    if (sig === api.sirenSig) return;
    api.sirenSig = sig;
    const slot = root.querySelector(".sirenslot");
    slot.innerHTML = sirenBtnHtml(h, t, { style: "width: 100%" });
    slot.style.display = slot.innerHTML ? "" : "none";
    bindSirenBtns(slot, h);
  };
  api.syncSirens(hass);
  const slider = root.querySelector("lumico-sentinel-slide-confirm");
  slider.label = tr(hass, ev.type === "maintenance" ? "slide_done" : "slide_ack");
  slider.doneLabel = tr(hass, ev.type === "maintenance" ? "done_maint" : "done_ack");
  slider.addEventListener("confirm", async () => {
    api.busy = true;
    popupSound(false);
    try { await store.ack(ev.id); } catch (e) { console.error("LUMICO Sentinel ack failed", e); }
    setTimeout(() => { api.busy = false; host.remove(); if (POPUP.active === api) POPUP.active = null; popupUpdate(hass); }, 900);
  });
  root.querySelector(".later").addEventListener("click", () => {
    POPUP.snoozed.set(ev.id, Date.now() + (Number(cfg.snooze_minutes) || 10) * 60000);
    host.remove();
    if (POPUP.active === api) POPUP.active = null;
    popupSound(false);
    popupUpdate(hass);
    setTimeout(() => popupUpdate(hass), (Number(cfg.snooze_minutes) || 10) * 60000 + 500);
  });
  return api;
}

class LumicoSentinelPopupCard extends HTMLElement {
  static getStubConfig() { return { severities: ["alarm"] }; }
  static getConfigForm() {
    const h = currentHass();
    return {
      schema: [
        { name: "severities", selector: { select: { multiple: true, mode: "list", options: [
          { value: "alarm", label: tr(h, "prio_alarm") }, { value: "warning", label: tr(h, "prio_warning") },
          { value: "info", label: tr(h, "prio_info") }, { value: "reminder", label: tr(h, "prio_reminder") },
        ] } } },
        { name: "wake_screen", selector: { boolean: {} } },
        { name: "sound", selector: { boolean: {} } },
        { name: "snooze_minutes", selector: { number: { min: 1, max: 120, mode: "box" } } },
      ],
      computeLabel: (s) => tr(currentHass(), `f_${s.name}`),
    };
  }
  setConfig(config) {
    this._config = { severities: ["alarm"], wake_screen: true, sound: true, snooze_minutes: 10, ...config };
    this._paint();
  }
  set hass(hass) {
    this._hass = hass;
    if (!this._unsub && this.isConnected) this._start();
    POPUP.active?.syncSirens?.(hass);
  }
  set editMode(v) { this._edit = !!v; this._paint(); }
  set preview(v) { this._prev = !!v; this._paint(); }
  getCardSize() { return 0; }
  getGridOptions() { return { columns: 12, rows: "auto" }; }
  connectedCallback() {
    POPUP.cards.add(this);
    if (this._hass && !this._unsub) this._start();
    this._paint();
  }
  disconnectedCallback() {
    POPUP.cards.delete(this);
    if (this._unsub) { this._unsub(); this._unsub = null; }
    if (!POPUP.cards.size && POPUP.active) { POPUP.active.close(); POPUP.active = null; popupSound(false); }
  }
  _start() {
    const hass = this._hass;
    this._unsub = SentinelStore.for(hass).subscribe(() => popupUpdate(hass));
  }
  _paint() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const show = this._edit || this._prev;
    this.style.display = show ? "" : "none";
    this.shadowRoot.innerHTML = show ? `<ha-card style="padding: 14px 16px; font-family: ${FONT}; font-size: 14px; display: flex; align-items: center; gap: 10px">
        <ha-icon icon="mdi:alarm-light-outline"></ha-icon>${esc(tr(this._hass || currentHass(), "pop_card"))}</ha-card>` : "";
  }
}
customElements.get("lumico-sentinel-popup-card") ||
  customElements.define("lumico-sentinel-popup-card", LumicoSentinelPopupCard);

/* ------------------------------------------------------- card picker */
window.customCards = window.customCards || [];
for (const c of [
  { type: "lumico-sentinel-list-card", name: "LUMICO Sentinel — list", description: "Events, alarms and maintenance with archive" },
  { type: "lumico-sentinel-widget-card", name: "LUMICO Sentinel — widget", description: "Top-priority event at a glance" },
  { type: "lumico-sentinel-popup-card", name: "LUMICO Sentinel — alarm pop-up", description: "Full-screen pop-up for unacknowledged alarms (invisible on the dashboard)" },
]) {
  if (!window.customCards.some((x) => x.type === c.type)) window.customCards.push({ ...c, preview: false });
}
console.info(`%c LUMICO Sentinel cards %c ${VERSION} `, "background:#F8B92C;color:#1C1C1C;font-weight:700", "background:#1C1C1C;color:#F8B92C");
