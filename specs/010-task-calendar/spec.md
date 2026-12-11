# Feature Specification: Task Calendar

**Feature Branch**: `feature/calendar-view`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Add a calendar inside the task board to see upcoming tasks and open the existing task editor from a calendar entry.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See upcoming tasks (Priority: P1)

As a partner, I can see when my visible tasks are due from within the board.

**Why this priority**: Seeing deadlines together helps partners plan upcoming work.

**Independent Test**: Open the calendar from the board with dated shared and private tasks and verify the entries for each account.

**Acceptance Scenarios**

1. **Given** a signed-in partner opening “Tablero”, **when** they use the “Lista / Calendario” switch, **then** they can move from the default “Lista” view to the current month and back within “Tablero”.
2. **Given** a task with a deadline in the displayed period, **when** the calendar displays that period, **then** it shows the task on its due date if it matches the selected visibility filter. Completed tasks have a visible and accessible completion indicator.
3. **Given** both partners have private tasks with deadlines, **when** either opens the calendar, **then** they see eligible shared tasks and their own eligible private tasks.

4. **Given** a partner viewing the calendar on a phone, **when** they tap a day, **then** they can see and select that day’s matching tasks.
5. **Given** a partner viewing another month, **when** they choose “Hoy”, **then** the calendar returns to the month containing today. Previous and next controls move one month at a time.
6. **Given** dated and undated tasks, **when** the partner switches among “Todas”, “Compartidas”, and “Privadas”, **then** both views apply the selected filter and undated tasks appear only in “Lista”.

### User Story 2 - Edit a task from its date (Priority: P2)

As a partner, I can select a calendar entry to edit the task through the existing task modal.

**Why this priority**: A partner can act on a deadline directly from the calendar.

**Independent Test**: Select a task in the calendar, change its deadline, save, and verify its placement using the saved deadline.

**Acceptance Scenarios**

1. **Given** an online partner viewing a task in the calendar, **when** they select its entry, **then** the existing editor opens with that task's values.
2. **Given** the editor was opened from the calendar, **when** the partner saves a new deadline or cancels, **then** they return to the same calendar period. A saved change determines where the task appears.
3. **Given** an offline partner with previously loaded board data, **when** they open the calendar, **then** eligible cached tasks remain visible and the board communicates stale data and read-only access.

### Edge Cases

- A period with no matching tasks displays a Spanish empty state and remains navigable.
- Multiple tasks due on the same date remain individually discoverable and selectable.
- If an edit moves the entry out of view, closing the editor restores focus to a logical calendar control.
- Failed saves follow existing editor behavior and leave the calendar reflecting the last saved deadline.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: “Tablero” MUST offer a “Lista / Calendario” switch and open in “Lista” by default.
- **FR-002**: “Calendario” MUST show a month on desktop and mobile, initially the month containing today. Partners MUST be able to move to the previous or next month and return to the current month with “Hoy”. Selecting a day on mobile MUST reveal its matching tasks as individually selectable entries.
- **FR-003**: The calendar MUST place every eligible dated task on its due date using the board’s existing date interpretation, including overdue and completed tasks. Completed tasks MUST have a visible and accessible completion indicator. Both views MUST share the selected “Todas / Compartidas / Privadas” filter and honor existing task access rules. Tasks without deadlines MUST remain available in “Lista” according to that filter.
- **FR-004**: Selecting a calendar entry online MUST open the same edit modal as selecting the task on the board, with the existing save, cancel, and validation behavior.
- **FR-005**: The calendar MUST reflect saved task updates through the existing synchronization behavior and support read-only viewing of authorized cached tasks offline.
- **FR-006**: Calendar text MUST be in Spanish. Partners MUST be able to navigate periods, select visible tasks, and return from the editor using touch, keyboard, and assistive technology.

### Preferred Calendar Layout

Use **Tareas en el mes** from the [interactive concepts](calendar-concepts.html). On desktop, show task titles inside their due-date cells so partners can scan deadlines across the month and select a task directly. When titles exceed the space in a cell, give users a clear way to reveal all tasks for that date. On mobile, show a compact month grid with task counts. Tapping a day reveals all of its tasks in a list below the grid.

### Key Entities

- **Task** — An existing shared or private board item with a title, status, and optional deadline.
- **Calendar entry** — A selectable representation of a task on its due date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Each partner can find the due date of a known upcoming task within 30 seconds of opening the board in a representative acceptance scenario.
- **SC-002**: Every eligible task in the acceptance fixture appears on its correct date and zero entries expose the other partner's private tasks.
- **SC-003**: One selection opens the existing edit modal for each selectable task tested. All successful deadline edits are reflected when returning to the calendar.
- **SC-004**: Both partners can complete the calendar navigation and editing scenarios using a touch screen or keyboard.

## Assumptions

- The feature uses the existing two-partner operating model and free-tier assumptions. Existing notification rules and delivery dependencies apply to edits made through the modal.
- The initial scope is viewing deadlines and editing existing tasks through the modal.
