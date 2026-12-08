# Feature Specification: Shared Bucket List

**Feature Branch**: `feature/bucket-list`

**Created**: 2026-12-08

**Status**: Draft

[UI design proposal](ui-design.md)

**Input**: Add a shared bucket list alongside the task board so both partners can save ideas, organize them into fixed categories, and see what they have completed together.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save an idea together (Priority: P1)

Either partner can switch from the task board to **Lista de deseos**, save an idea, and find it again. The other partner can see the same entry after synchronization.

**Why this priority**: Saving and sharing ideas is the central purpose of the list.

**Independent Test**: Use two authorized accounts to create and view entries, then switch back to the board.

**Acceptance Scenarios**:

1. **Given** a signed-in partner opens the app, **When** they select **Lista de deseos** and then **Tablero**, **Then** they can switch between the two areas and use the existing task board.
2. **Given** either partner is viewing the list online, **When** they save a title and one valid category, **Then** the entry appears in the active list for both partners after synchronization and stays separate from board tasks.
3. **Given** a partner enters a description, the budget note `Q150 por persona`, and two valid links, one labeled and one unlabeled, **When** either partner views the saved entry, **Then** they see the saved details and can open both links. The unlabeled link displays its address.
4. **Given** active entries across several categories, **When** a partner opens the list or selects **Todas**, **Then** they see all active entries with the newest created first. Selecting one category shows active entries in that category.
5. **Given** a person outside the two authorized accounts tries to open the list or change an entry, **When** they attempt access, **Then** they cannot see or change any entry.

### User Story 2 - Maintain the list and see completed ideas (Priority: P2)

Either partner can keep an entry current, mark it completed, bring it back, or remove it.

**Why this priority**: The partners need to manage ideas as their plans change and revisit what they have done.

**Independent Test**: With entries created by both partners, exercise each action from the other partner's account and verify the result in both accounts.

**Acceptance Scenarios**:

1. **Given** an active or completed entry, **When** either partner edits its details, including adding, changing, or removing a link, **Then** both partners see the saved details after synchronization.
2. **Given** an active entry, **When** either partner completes it, **Then** it leaves all active views and appears in **Completado**, which shows the most recently completed entry first. The entry keeps its category. Reopening it returns it to its category in the active list.
3. **Given** an active or completed entry, **When** either partner requests deletion, **Then** they must explicitly confirm. Canceling preserves the entry. Confirming permanently removes it for both partners after synchronization.
4. **Given** notifications are enabled for board tasks, **When** a partner creates, edits, completes, reopens, or deletes a bucket list entry, **Then** the activity sends neither a notification nor a reminder.

### User Story 3 - Review saved ideas offline (Priority: P3)

A partner can consult ideas they previously loaded on their device when a connection is unavailable.

**Why this priority**: Saved details remain useful while traveling or planning away from a reliable connection.

**Independent Test**: Load the list under an authorized account, disconnect, view the saved list, and reconnect after the other partner changes an entry.

**Acceptance Scenarios**:

1. **Given** a signed-in partner has previously loaded the list, **When** they open it offline, **Then** they can read their last saved active and completed entries, see a Spanish stale-data notice, and cannot save changes.
2. **Given** the signed-in account has no saved list, **When** they open it offline, **Then** they see a Spanish message that a connection is needed.
3. **Given** the list was displayed offline, **When** the connection returns and synchronization succeeds, **Then** the list shows current entries and the stale-data notice clears.
4. **Given** an account has a saved list on a device, **When** that account signs out, **Then** its saved list is unavailable after sign-out and to another account signed in on that device.

### Edge Cases

- A blank or whitespace-only title, a missing or unsupported category, and an invalid or unsupported link address prevent saving and receive Spanish validation feedback. A missing description, budget note, or set of links is valid.
- An empty active list, an active filter with no matches, and an empty **Completado** view each show a Spanish empty-state message.
- If a save fails, the user sees a Spanish error and can retry with the details they entered. A failed synchronization leaves the last authorized list visibly marked as potentially stale when one is available.
- On mobile and with keyboard or assistive technology, navigation, filters, forms, links, the deletion confirmation, and status feedback remain usable.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST open on the task board and offer signed-in navigation between **Tablero** and **Lista de deseos** in both areas. Bucket list entries MUST stay separate from tasks and existing task workflows.
- **FR-002**: Only the two authorized partners MUST be able to access the list. Each MUST have equal rights to view, create, edit, complete, reopen, and delete any entry.
- **FR-003**: An entry MUST require a nonblank title and exactly one category from **Viajes**, **Comida**, **Lugares**, **Planes**, and **Compras**. It MUST allow an optional description and optional free-form budget note, including estimates, ranges, and per-person amounts. Categories are fixed in this release.
- **FR-004**: Each entry MUST support zero or more useful links that partners can add, edit, remove, and open. Every saved link MUST have a valid HTTP or HTTPS address and MAY have a label. An unlabeled link MUST display its address.
- **FR-005**: The main view MUST default to **Todas**, show active entries newest created first, and allow filtering by each fixed category.
- **FR-006**: Completing an entry MUST move it out of the active views and into **Completado**, ordered by most recent completion first. Reopening an entry MUST return it to the active list. Both transitions MUST preserve its category and details.
- **FR-007**: Deleting an entry from either view MUST require explicit confirmation. Confirming MUST permanently remove the entry. Canceling MUST preserve it.
- **FR-008**: Saved changes MUST synchronize between the two accounts. Viewing offline MUST be read-only and limited to the last authorized list for the signed-in account. The app MUST identify potentially stale data, explain when a connection is needed, and clear access to the saved list on sign-out.
- **FR-009**: Bucket list activity MUST generate zero task notifications or reminders.
- **FR-010**: All feature controls, empty states, validation messages, and error and status feedback MUST be in Spanish. Core flows MUST support mobile, keyboard, and assistive-technology use, with accessible labels and status messages. Failed saves MUST preserve entered details for retry.

### Key Entities *(include if feature involves data)*

- **Bucket list entry**: A shared idea with a title, one category, optional description and budget note, useful links, creation time, and active or completed status. A completed entry has a completion time.
- **Useful link**: A web address associated with one entry, optionally named by a partner.
- **Category**: One of the five fixed choices for organizing an entry. An entry retains its category throughout completion and reopening.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Both partners can switch between the two areas and create a valid entry in under one minute each during a usability walkthrough. Both complete the walkthrough without assistance.
- **SC-002**: Across both accounts, all tested create, edit, complete, reopen, and delete actions produce the same visible outcome after successful synchronization. No tested bucket list entry appears on the task board.
- **SC-003**: All tested active entries appear in the expected category filter, and every completed entry appears only in **Completado** until reopened or deleted.
- **SC-004**: In offline trials, both accounts can read their own last authorized list when available, see an explanation when it is absent, and make zero offline saves. All tested unauthorized access attempts are rejected.
- **SC-005**: All tested bucket list actions produce zero notifications and reminders. The existing task board walkthrough passes after switching between areas.

## Assumptions

- The existing two partner accounts are the only audience. The feature uses the existing sign-in experience and is expected to fit normal two-person use within the project's free-tier operating constraints.
- The launch view is **Tablero**, the feature label is **Lista de deseos**, and both lists use the newest-first ordering described above.
- Useful links open external destinations. Availability of the destination depends on the external site and the user's connection.
- Constitution principles on equal access, consistent and available information, privacy, and Spanish accessible use are verified through the two-account, offline, unauthorized access, and accessibility scenarios. Existing notification delivery limitations continue to apply to board notifications. The bucket list has no delivery dependency.
