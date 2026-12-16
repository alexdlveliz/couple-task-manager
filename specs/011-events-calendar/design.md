# Events Calendar — Design Proposal

**Status**: Proposed for review; no UI has been implemented or approved.

[Open the interactive visual mock](calendar-mock.html) · [Desktop preview](calendar-desktop.png) · [Mobile preview](calendar-mobile.png). Sample data is illustrative; the mock does not save events.

## Surface brief

- **Mode and audience**: Operate. Two partners use a private, Spanish-language workspace, primarily on phones, to answer “what is happening and when?” and maintain their own or shared plans.
- **Design intent**: A calendar that reads like the rest of the app's warm daily journal, with the selected day providing a clear route from an overview to event details. Use the existing visual system in [DESIGN.md](../../DESIGN.md): warm canvas and light surfaces, dark green primary controls, Georgia headings, Trebuchet MS body text, and familiar rounded controls. Reuse the existing task calendar's interaction conventions without mixing its content with events.
- **Primary action**: “Nuevo evento” is visible at the top of Eventos. The calendar remains the largest and most prominent content region.
- **Boundaries**: This is a standalone Eventos destination. Tasks and bucket-list items remain in their own views. Do not redesign the app shell or existing calendar as part of this proposal.

## Proposed layout

### Desktop

```text
Eventos                                    [ + Nuevo evento ]
Tus planes, en un solo lugar

[ ‹ ]             Diciembre 2026             [ › ] [ Hoy ]
 lun       mar       mié       jue       vie       sáb       dom
┌─────────┬─────────┬─────────┬─────────┬─────────┬─────────┬─────────┐
│  30     │  1      │  2      │  3      │  4      │  5      │  6      │
│         │ 09:00   │         │ 18:00   │         │         │         │
│         │ Ejemplo │         │ Ejemplo │         │         │         │
└─────────┴─────────┴─────────┴─────────┴─────────┴─────────┴─────────┘
                         ... remaining weeks ...
```

Month cells show start time and title where space permits. A labeled overflow action reveals all events on that date. Today and the selected day have distinct visible and accessible indicators. Selecting an entry opens its details; selecting a date reveals that day's full agenda. Use small labeled private/shared indicators in the agenda or details, not color alone. Events spanning days appear on each overlapping date with a continuation indicator. Example labels are illustrative, not existing events.

### Mobile

```text
Eventos                   [ + Nuevo evento ]
[ ‹ ]     Diciembre 2026      [ › ] [ Hoy ]
 lu   ma   mi   ju   vi   sá   do
 30    1    2    3    4    5    6
      •2        •1
 ... compact month grid ...

Jueves 3 de diciembre
18:00 – 19:30  Cena en casa
Compartido · Se repite
```

Keep the full month visible with date numbers and event counts; tapping a day reveals all its occurrences in a vertically stacked agenda below. Counts have accessible text, and selection remains visible without color alone. The agenda rows display time, title, and concise sharing or recurrence labels; full descriptions stay in details. Touch targets meet the existing 44 px control convention. Long titles wrap and do not obscure actions.

## Event flow

1. **Create**: “Nuevo evento” opens a focused form. Group title and optional description first; start, end, visible time zone, and calculated duration second; visibility and recurrence last. Use explicit labels “Compartido” and “Privado”, with brief explanations of who can see each.
2. **Repeat**: “No se repite” is the default. Selecting repetition reveals interval and frequency; weekly repetition reveals labeled weekday toggles, and all repeating modes reveal “Sin fin”, “Hasta una fecha”, and “Después de un número de veces”. Summarize the rule in Spanish before saving.
3. **Inspect and manage**: Opening an occurrence shows title, dates and times, time zone, duration, description if present, sharing, recurrence, and the two reminder timings. Offer labeled edit and delete actions. For a recurring item, ask whether the change affects “Solo este evento” or “Toda la serie”; require a separate deletion confirmation.
4. **Feedback**: Show save progress and success or failure in Spanish. Return focus to the triggering item or a sensible calendar control after closing a dialog; retain the selected month and day when possible.

## States and accessibility

- Empty month: keep navigation and creation available and show “No hay eventos este mes”. Empty selected day: “No hay eventos este día”.
- Loading: identify the calendar as loading without presenting an empty month as authoritative. On failure offer a retry and preserve the last confirmed data if available.
- Offline: label locally available information as potentially outdated and disable changes with a clear explanation. Account changes must never expose another partner's private cached entries.
- Notifications: link to existing notification status and explain when the device cannot receive reminders; do not present scheduled or submitted reminders as confirmed delivery.
- Use semantic calendar controls with descriptive date names, visible keyboard focus, predictable keyboard navigation, announced selection and errors, and non-color privacy/recurrence indicators. Respect reduced motion and avoid motion as the only feedback.
- At narrow widths preserve readable labels and 44 px controls; let navigation wrap instead of clipping. Ensure agenda items, dialogs, and validation remain usable under text zoom.

## Decisions to review before implementation

This document recommends one composition based on the existing task calendar, rather than recording an approved visual choice. Review whether the desktop month with entries and the mobile month plus selected-day agenda suit the events workflow. Validate actual responsive and assistive-technology behavior during implementation; these wireframes are not rendered UI.
