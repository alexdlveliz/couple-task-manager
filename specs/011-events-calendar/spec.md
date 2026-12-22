# Feature Specification: Events Calendar

**Feature Branch**: `feature/events`

**Created**: 2026-12-16

**Status**: Draft

**Input**: Add a separate calendar for shared and private events, recurrence, and notifications 24 hours before and at the start of each occurrence.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create and review events (Priority: P1)

As a partner, I want to create an event and find it on a dedicated calendar, so I can see what is happening and when.

**Why this priority**: A trustworthy calendar and event creation deliver the basic value of the feature.

**Independent Test**: Create shared and private one-time events, navigate the calendar as both partners, and open their details.

**Acceptance Scenarios**:

1. **Given** a signed-in partner in Eventos, **when** they save a title, optional description, start and duration and choose shared, **then** both partners can find and open the saved event on its dates and see its duration.
2. **Given** a private event, **when** each partner opens Eventos, **then** only its creator can see or access its details.
3. **Given** a displayed month, **when** the partner navigates to another month or chooses Hoy, **then** the calendar shows the requested month or the month containing today.
4. **Given** several events on a date, **when** the partner selects that date, **then** every authorized event for that date is discoverable and individually selectable on desktop and mobile.
5. **Given** invalid or missing required values, **when** the partner attempts to save, **then** the event is not saved, the entered values remain, and an accessible Spanish explanation identifies the issue.

### User Story 2 - Repeat an event (Priority: P1)

As a partner, I want to define a repeat pattern and its ending, so I can see each occurrence without entering it separately.

**Why this priority**: Recurring events are a central requested capability.

**Independent Test**: Create each supported recurrence and compare the visible occurrences and ending against the chosen rule.

**Acceptance Scenarios**:

1. **Given** a positive interval and a daily, monthly, or yearly pattern, **when** the event is saved, **then** occurrences follow that interval from the initial event.
2. **Given** a weekly pattern with selected weekdays and a positive interval, **when** the event is saved, **then** occurrences appear on the selected weekdays in each eligible week, starting no earlier than the initial start.
3. **Given** a recurrence with no end, an end date, or a number of occurrences, **when** the calendar is viewed, **then** it displays occurrences according to the chosen limit; the end date is inclusive and the initial occurrence counts toward the total.
4. **Given** an occurrence crossing midnight, **when** viewing either date, **then** it is discoverable on each date it overlaps and its details show the actual start and end.

### User Story 3 - Manage an event or series (Priority: P2)

As a partner, I want to update or delete events and choose the scope for a repeating event, so that the calendar reflects changes in plans.

**Why this priority**: Events must remain useful when plans change.

**Independent Test**: Edit and delete one occurrence and then a whole series as authorized partners, verifying the other occurrences and visibility.

**Acceptance Scenarios**:

1. **Given** a shared event, **when** either partner edits or deletes it and confirms, **then** the change is reflected for both partners. Only the creator can access or manage a private event.
2. **Given** a repeating event, **when** an authorized partner edits or deletes an occurrence, **then** they can choose that occurrence or the whole series and the saved result matches the chosen scope.
3. **Given** an edit to one occurrence, **when** viewing other occurrences, **then** they retain their previously saved details and schedule.
4. **Given** a failed save or deletion, **when** the operation ends, **then** the last saved event remains authoritative and the partner sees an actionable Spanish error.

### User Story 4 - Receive occurrence reminders (Priority: P1)

As an eligible partner, I want reminders before and when an event starts, so I can prepare and attend.

**Why this priority**: Reminders are a requested core outcome for both one-time and repeating events.

**Independent Test**: With eligible notification devices, create shared and private events and check recipients and both reminder times for multiple occurrences.

**Acceptance Scenarios**:

1. **Given** a shared occurrence, **when** it is 24 hours before its start and when it starts, **then** a reminder for each point is addressed to both partners, including the creator.
2. **Given** a private occurrence, **when** either reminder is due, **then** it is addressed only to its creator and does not disclose private event information to the other partner.
3. **Given** an occurrence created or rescheduled less than 24 hours before it starts, **when** it is saved, **then** the elapsed advance reminder is not sent; its start reminder remains eligible if still in the future.
4. **Given** a deleted or rescheduled occurrence or a change in visibility, **when** a previously scheduled reminder becomes due, **then** only the current authorized occurrence and recipients are eligible; already delivered notifications cannot be recalled.
5. **Given** notifications are denied, unsupported, or known unavailable, **when** a partner reviews notification status, **then** Spanish guidance explains the limitation; event saving still succeeds.

### Edge Cases

- Duration must be positive elapsed time in whole minutes; events may span dates and their end is calculated from the start and duration.
- Recurrence intervals and occurrence counts must be positive whole numbers; weekly repetition requires at least one selected weekday and includes the initial event's weekday.
- For a monthly or yearly recurrence whose original day does not exist in an eligible month, skip that occurrence rather than move it; subsequent valid dates retain the original anchor. A skipped date does not count toward an occurrence limit.
- Recurrence follows the UTC calendar and time of the initial occurrence. Each viewer sees each instant in their device time zone, including any offset changes. For a nonexistent entered local time, move forward by the clock change; for a repeated time, use the earlier instant.
- An event ending exactly at midnight is shown on dates it actually overlaps, excluding the ending date if no time is spent on it.
- A period with no events remains navigable and shows an appropriate Spanish empty state. Long titles, overlapping events, and overflow remain discoverable without hiding other events.
- Repeated reminder processing must not generate duplicate reminders for the same recipient, occurrence and reminder point. Delivery can be delayed or unavailable; do not claim a notification was received merely because it was submitted.
- Offline viewing, synchronization failures, account switching, and private data must not expose the other partner's private events or suggest unsaved data is authoritative.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST provide a distinct Eventos view with a calendar as its main component; events MUST NOT appear in the task board, task calendar, or bucket list, and those items MUST NOT appear in the events calendar.
- **FR-002**: Authorized partners MUST be able to create, inspect, edit, and delete events with a required title, optional description, required start date and time, duration in HH:MM, and shared or private visibility. Hours may exceed 24. The product MUST save the elapsed duration and calculate the end from the start and duration. The form does not preview the end. Existing durations are rounded to the nearest minute when edited (ties up); zero requires correction.
- **FR-003**: Both partners MUST be able to view and manage shared events. Only a private event's creator MUST be able to discover, access, or manage it, including through direct requests, cached data, or notifications. Access MUST be enforced by the service.
- **FR-004**: The calendar MUST initially show the current month, provide previous and next month and Hoy controls, and expose every authorized occurrence on each date it overlaps. Selecting an occurrence MUST reveal its details and available actions.
- **FR-005**: Events MUST support one-time, every N days, every N weeks on selected weekdays, every N months, and every N years; N MUST be a positive integer. A weekly rule MUST include at least one selected weekday and the initial start weekday.
- **FR-006**: A recurring event MUST support no end, an inclusive end date, or a positive number of occurrences including the initial occurrence. Occurrences MUST NOT start before the initial event or after the selected ending.
- **FR-007**: A monthly or yearly occurrence whose anchored calendar date does not exist MUST be skipped, without changing the anchor or counting it as an occurrence. Each occurrence MUST retain the event's duration unless individually edited.
- **FR-008**: An authorized partner editing or deleting a recurring event MUST choose between the selected occurrence and the entire series. Individual changes MUST NOT alter other occurrences; a whole-series edit replaces all individual changes and cancellations with the new series rule. Deletion MUST require confirmation.
- **FR-009**: For each eligible occurrence, the product MUST generate one reminder addressed to each eligible partner exactly 24 hours before its start and one at its start. Shared events address both partners; private events address only their creator. Reminders MUST be in Spanish and MUST NOT include the description.
- **FR-010**: When a reminder time has already passed at creation or rescheduling, that reminder MUST NOT be generated retroactively. Future reminders MUST reflect current saved timing, visibility, deletion, and authorization; processing MUST NOT create duplicates for the same recipient, occurrence and reminder point.
- **FR-011**: Under normal service availability, due reminders MUST be submitted for delivery within approximately one minute of their target time. Notification failure MUST NOT prevent or undo saving. The product MUST explain known permission, device, and service limitations and MUST NOT promise receipt.
- **FR-012**: Saved event data MUST be authoritative and synchronize between partners. Previously authorized, locally available event information MUST remain viewable offline with an explicit stale-data warning; offline changes MUST be unavailable. Failed changes MUST preserve the last saved data and show an actionable error.
- **FR-013**: All user-facing text, validation, reminders, and guidance MUST be Spanish. Calendar navigation, event details, forms, scope choices, and errors MUST work with touch, keyboard, and assistive technology, without relying on color alone.
- **FR-014**: Event times MUST be saved as UTC and displayed in the viewer’s device time zone. Recurrence MUST follow the UTC calendar and time. The form MUST NOT ask for a time zone or daylight-saving choices. Resolve nonexistent entered local times by moving forward and repeated times by selecting the earlier instant.

### Key Entities

- **Event**: A shared or creator-private calendar item with title, optional description, time zone, start, calculated end, elapsed duration, creator, and recurrence choice.
- **Recurrence rule**: The frequency, positive interval, optional weekly weekdays, and selected end condition for an event series.
- **Occurrence**: One scheduled instance of an event, including any individual changes or cancellation; it retains its identity when individually moved.
- **Reminder**: A notification for a specific occurrence, recipient, and reminder point, subject to current authorization and device availability.
- **Partner**: One of the two authorized account holders, who may create and manage eligible events and receive reminders.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In representative acceptance tests, each partner can create a one-time event and locate it on the calendar within two minutes using touch or keyboard.
- **SC-002**: All fixture occurrences for every supported recurrence and end condition appear on their expected dates, including multi-day and skipped-date cases, with no extra occurrences.
- **SC-003**: In two-account privacy tests, 100% of shared events are accessible to both partners and zero private event details are accessible to the other partner, including offline and direct-access attempts.
- **SC-004**: In controlled tests, each eligible occurrence produces exactly one reminder per eligible partner at each future reminder point; under normal service availability all are submitted within approximately one minute of the target.
- **SC-005**: All tested single-occurrence and series edits and deletions affect only their selected scope, and failed or offline changes leave saved information intact.
- **SC-006**: Both partners can navigate the calendar, inspect an event, and create a recurring event with touch and keyboard; tested controls and feedback are understandable with assistive technology.

## Assumptions

- The app remains limited to its two provisioned partners. Shared events are equally manageable by both; visibility can be changed when editing. A whole-series edit replaces all individual occurrence changes and cancellations with the new series rule.
- Entered dates and times use the current device time zone; duration means elapsed time. Existing series convert using their first saved instant as the UTC anchor, with individual edits and cancellations removed.
- Weekly recurrence is anchored to the week containing the initial event; weeks begin Monday. The first occurrence is the entered start and must match a selected weekday.
- No all-day events, invitations to other people, external calendar synchronization, attachments, custom reminders, or notification history are included in this initial scope.
- The existing notification enablement and device-specific delivery model are prerequisites. Best-effort delivery depends on permission, connectivity, platform services, and free-tier availability; supported iPhone use may require Home Screen installation. Planning must verify quotas for two partners and recurrence expansion.
- Constitution principles I–VI apply: validate equal shared access, privacy, authoritative synchronization and offline behavior, reminder timing, Spanish accessibility, and free-tier operation.
- The [design proposal](design.md) is a proposed direction for review, not a visual implementation or an approved final design.
