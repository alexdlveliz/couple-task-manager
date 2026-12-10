# Feature Specification: Simplify Task Board

**Feature Branch**: Unassigned

**Created**: 2026-12-10

**Status**: Draft

**Input**: Replace the status columns with a two-state task board, a visibility dropdown, an active-task summary, grouped lists, one-action completion, and swipe-to-reveal deletion with confirmation. Use the supplied image as the visual reference.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See what needs attention (Priority: P1)

A partner opens the default board, chooses which tasks to see, and scans the active summary and task groups.

**Why this priority**: The default board is where both partners decide what to work on.

**Independent Test**: Open the board with a mix of deadlines, states, and visibility settings. Change the dropdown and compare each total and list with the matching tasks.

**Acceptance Scenarios**:

1. **Given** a signed-in partner, **when** they open the board, **then** “Todas” is selected and the board shows the summary followed by “Vencidas”, “Esta semana”, “Más adelante”, and “Hechas”.
2. **Given** shared tasks and private tasks belonging to each partner, **when** the viewer selects “Compartidas” or “Privadas”, **then** all summary metrics and lists reflect that selection, and the other partner's private tasks never contribute to rows or counts.
3. **Given** seven pending tasks due before the current week, yesterday within the current week, earlier today, later today, later this week, next week, and without a deadline, plus one completed task, **when** all are visible, **then** the summary shows 7 active, 2 today, 4 this week, 1 future, and 3 overdue. “Vencidas” shows 1 task, “Esta semana” shows 4, “Más adelante” shows 2, and “Hechas” shows 1.
4. **Given** a pending task due before the current week, **when** the board opens, **then** it appears only in “Vencidas” with an overdue indicator and contributes to the active and overdue metrics. A pending task whose deadline passed during the current week appears only in “Esta semana” and also contributes to the overdue metric.

### User Story 2 - Complete a task in one action (Priority: P1)

A partner activates the circular control on a pending row and sees the task move to “Hechas” after saving.

**Why this priority**: Completion is the main action on the simplified board.

**Independent Test**: Complete a pending task from a row, then reload and check the updated summary and lists from both authorized accounts.

**Acceptance Scenarios**:

1. **Given** a visible pending task, **when** its completion control is activated and the change saves, **then** it moves to “Hechas”, its completed state is visible and announced, and it leaves every active metric it contributed to.
2. **Given** a completed task, **when** an authorized partner restores it to pending through the task editor, **then** it returns to the appropriate pending list and the summary updates.
3. **Given** a saved board with tasks from the original status scheme, **when** it is viewed after the change, **then** all previously incomplete tasks are pending and all completed tasks are still complete.

### User Story 3 - Delete a task with confirmation (Priority: P2)

A partner swipes left on a row to reveal “Eliminar” and chooses whether to remove the task.

**Why this priority**: The partner can remove a task from the same view while keeping an explicit confirmation step.

**Independent Test**: For both a pending row and a completed row, reveal the action, cancel once, then confirm and reload.

**Acceptance Scenarios**:

1. **Given** an authorized viewer and a visible task, **when** the viewer swipes left, **then** “Eliminar” appears. Activating it opens a confirmation dialog that identifies the task.
2. **Given** an open confirmation dialog, **when** the viewer cancels or dismisses it, **then** the task and its counts are unchanged.
3. **Given** an open confirmation dialog, **when** the viewer confirms and deletion succeeds, **then** the task disappears from the relevant list and counts and stays removed after reload and synchronization.
4. **Given** a viewer using a keyboard, mouse, or assistive technology, **when** they access the row actions, **then** they can reach the same delete action and complete or cancel the confirmation without swiping.
5. **Given** a private task, **when** the other partner attempts to delete it, **then** the request is denied without revealing the task's existence or changing either partner's board.

### User Story 4 - Edit a task from its title (Priority: P2)

A partner opens the existing task editor directly from the title of a pending or completed task.

**Why this priority**: Partners can update a task from the grouped board with a dedicated editing action.

**Independent Test**: Tap a pending task title on a touch screen and save a title change. Use only the keyboard to open a completed task from its title and verify that the editor displays the correct task.

**Acceptance Scenarios**:

1. **Given** a visible pending or completed row, **when** an authorized partner taps its title, **then** the existing editor opens for that task with its saved details. Opening the editor leaves the task state unchanged and does not reveal the delete action.
2. **Given** a partner using only the keyboard, **when** they tab to the title, **then** it has a visible focus indicator and can open the same editor using Enter or Space.
3. **Given** a partner has opened the editor from the title, **when** they save a valid change, **then** the board reflects the saved details and any resulting changes to the list and summary counts.

### Edge Cases

- An empty filter displays zero summary metrics and clearly labeled empty groups.
- A deadline belongs to the calendar day and week in the time zone used by the board to display it. Crossing midnight or the week boundary updates the relevant metrics and grouping. When a new week starts, any task still pending with a deadline in the previous week moves to “Vencidas”.
- A deadline earlier today can contribute to Today, This week, and Overdue. A completed task can appear in “Hechas” regardless of its deadline.
- Offline views show the last authorized snapshot and its stale-data indication. Completion and deletion require a connection. A failed action shows a Spanish error and leaves the board consistent with the last confirmed state until it can synchronize.
- If two partners act on the same shared task, both converge on the saved result. A stale completion or edit cannot restore a successfully deleted task. Repeat activation cannot duplicate successful completion effects.
- Touch scrolling and revealing an action leave the task state unchanged. A dismissed or failed confirmation returns the viewer to an available row action. After successful deletion, focus moves to a logical remaining control.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Tasks MUST have exactly two statuses, pending and complete. New tasks MUST start pending. Existing “Por hacer”, “En progreso”, and “Bloqueada” tasks MUST become pending and existing completed tasks MUST stay complete, preserving task identity, assignment, visibility, and deadline.
- **FR-002**: The default board MUST present a Spanish visibility dropdown above an active-task summary card and four stacked list cards in this order: “Vencidas”, “Esta semana”, “Más adelante”, and “Hechas”. “Todas” MUST include all shared tasks and the viewer's own private tasks, “Compartidas” only shared tasks, and “Privadas” only the viewer's own private tasks.
- **FR-003**: The summary MUST show counts for visible pending tasks in total, due today, due within the current calendar week including today, due after the current calendar week, and overdue. A pending task is overdue once its deadline is reached. Summary metrics can overlap. Pending tasks without deadlines MUST contribute to the active total only.
- **FR-004**: Each group MUST show its row count. “Vencidas” MUST contain pending tasks with deadlines before the start of the current week. “Esta semana” MUST contain pending tasks due within the current week, including any whose deadline has already passed this week. “Más adelante” MUST contain pending tasks due after the current week and tasks without a deadline. “Hechas” MUST contain all visible completed tasks. Every task matching the filter MUST appear in exactly one group.
- **FR-005**: Each row MUST show the task title and existing assignee. Overdue rows and completed rows MUST communicate their state without relying on color alone. The board MUST retain access to task creation.
- **FR-006**: Each row MUST offer a labeled 20-by-20-pixel circular status control. One activation completes a pending task or reopens a completed task as pending. Authorized users can also reopen a completed task from the task editor.
- **FR-007**: Swiping left on a task row MUST reveal a Spanish delete action. An accessible action without a gesture MUST also be available. The action MUST require explicit confirmation in a dialog with distinct cancel and delete choices before any removal.
- **FR-008**: Both partners MUST have equal authority to complete, reopen, and delete shared tasks regardless of assignment. Only the creator MUST be authorized to perform those actions for a private task. These checks MUST apply to saved changes independently of the board controls.
- **FR-009**: Confirmed changes MUST persist through reload and synchronize to authorized views. Deletion MUST remove the task from subsequent board snapshots and end its eligibility for future reminders and overdue notices.
- **FR-010**: The board and task actions MUST use Spanish labels and feedback and support touch, keyboard, and assistive technology. The confirmation dialog MUST expose its title and choices and manage focus on open and close.
- **FR-011**: Completion and reopening MUST follow the existing notification recipient, preference, and deadline-cycle rules. Converting legacy statuses MUST preserve existing deadlines and their notification cycles without generating task-change notices.

- **FR-012**: Each pending or completed row MUST use its title as a labeled, keyboard-focusable control that opens the existing editor for that task when tapped or activated with Enter or Space. The title MUST display a visible keyboard focus indicator. Activating the title MUST only open the editor. The circular completion control and swipe-to-reveal deletion MUST remain separate actions.

### Key Entities

- **Task** represents a board item with a title, an assignee, shared or private visibility, a pending or complete status, and an optional deadline.
- **Board view** presents the selected visibility, active-task metrics, and a single group membership for every included task.
- **Partner** is an authorized account that can act on shared tasks and its own private tasks.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All summary metrics and group counts match the expected results for each of the three filters across both accounts, including completed, undated, overdue, and week-boundary fixtures.
- **SC-002**: Every tested authorized completion takes one activation from a pending row, persists after reload, and moves the task to “Hechas” while updating the affected counts.
- **SC-003**: Every tested cancellation, dismissal, or unauthorized deletion leaves the task intact. Every successful confirmed deletion disappears on reload and from the next synchronized view for each authorized partner.
- **SC-004**: Both partners can filter, edit from the task title, complete, and confirm or cancel deletion on a mobile screen and by keyboard without assistance. An assistive-technology check exposes action labels, task state, and dialog choices in Spanish.
- **SC-005**: Every task in the legacy-status fixture retains its title, assignee, visibility, and deadline and maps to the expected status. Recipient and overdue-cycle checks continue to pass for shared and private tasks.

## Assumptions

- The board uses its existing displayed local time zone. The week runs Monday through Sunday. Date-based counts and the time-based overdue metric can overlap.
- “Vencidas” appears first to surface tasks carried over from earlier weeks. Undated tasks appear in “Más adelante”. Card totals count their rows. The summary’s overdue metric also counts missed deadlines from the current week.
- The owner shown on each row is the existing assignee. The image informs the card hierarchy and completion-control shape. Existing assignment rules apply.
- Confirmed deletion removes the task from the board with no restore flow in this feature. A dedicated deletion notification is outside scope.
- Existing account limitations, offline viewing, and free-tier operation for two partners apply. Push delivery still depends on device permissions and service availability.

## Constitution Alignment

The acceptance scenarios and success criteria cover equal shared access, private-task isolation, saved-state synchronization, read-only offline access, Spanish accessibility, and existing notification behavior. The feature assumes the current free-tier operating model for two partners.
