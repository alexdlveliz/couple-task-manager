# shadcn migration inventory

The original app styling remains the visual reference. shadcn distributes editable source components; the copies under `src/client/components/ui/` are adapted to the existing design. Links point to the corresponding shadcn documentation.

| Existing control or screen | shadcn alternative and decision |
| --- | --- |
| Buttons throughout the app | [Button](https://ui.shadcn.com/docs/components/radix/button); migrated with existing native-element styles. |
| Text, numeric, date and time fields | [Input](https://ui.shadcn.com/docs/components/radix/input); migrated. Event start retains a single `datetime-local` Input because the shadcn date picker is a date composition and the app requires both date and time without inventing a default. |
| Labels and multiline text | [Label](https://ui.shadcn.com/docs/components/radix/label), [Textarea](https://ui.shadcn.com/docs/components/radix/textarea); migrated. |
| Native dropdowns | [Native Select](https://ui.shadcn.com/docs/components/radix/native-select); adapted to retain the original select element and appearance. |
| Task visibility, event visibility and series scope | [Radio Group](https://ui.shadcn.com/docs/components/radix/radio-group); migrated. |
| Recurrence weekdays | [Checkbox](https://ui.shadcn.com/docs/components/radix/checkbox); migrated. |
| Task deadline and recurrence end date | [Date Picker](https://ui.shadcn.com/docs/components/radix/date-picker), composed from [Calendar](https://ui.shadcn.com/docs/components/radix/calendar), [Popover](https://ui.shadcn.com/docs/components/radix/popover), Button and editable Input; migrated. |
| Task form, event form/details, bucket editor, notification settings | [Dialog](https://ui.shadcn.com/docs/components/radix/dialog); migrated, preserving each screen's focus and dismissal rules. Bucket detail is a page rather than a dialog. |
| Task deletion | [Alert Dialog](https://ui.shadcn.com/docs/components/radix/alert-dialog); migrated with safe initial focus and return focus. |
| Task and event month views | [Calendar](https://ui.shadcn.com/docs/components/radix/calendar) was considered; retained domain-specific grids because they render multiple task/event entries, counts, overflow and a mobile selected-day agenda, which the single-date picker does not supply. |
| Duration quick choices and hours/minutes | [Button Group](https://ui.shadcn.com/docs/components/radix/button-group) and Input considered; migrated the constituent Buttons and Inputs, retaining the existing fieldset and arrangement because duration is domain-specific. |
| Board view switcher and app navigation | [Tabs](https://ui.shadcn.com/docs/components/radix/tabs) considered; retained the existing navigation and pressed-button semantics, while migrating their Buttons, to preserve the current interaction and layout. |
| Status, errors, task rows and bucket entries | [Alert](https://ui.shadcn.com/docs/components/radix/alert), [Card](https://ui.shadcn.com/docs/components/radix/card) and [Item](https://ui.shadcn.com/docs/components/radix/item) considered; retained domain-specific semantic elements and existing live-region behavior. Their interactive controls use the migrated primitives. |

Visual comparison completed for sign-in, task editor, bucket-list editor, event editor, and notification dialog at desktop and mobile widths. Physical-device and screen-reader validation remain outstanding.
