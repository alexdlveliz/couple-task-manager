# Feature Specification: Shared Shopping Lists

**Feature Branch**: `feature/shopping-list`<br>
**Created**: 2026-12-30<br>
**Status**: Draft<br>
**Input**: Shared, reusable shopping lists for current and future purchases, including offline item check-off.

[Approved design — Option B, list overview](design.md)

## Clarifications

### Session 2026-12-30

- Q: What should happen if a partner adds or unchecks an item just before the other partner finishes a list that appeared complete? → A: Refresh the changed list and require the partner to select **Finalizar lista** again.
- Q: What should happen if a partner selects **Finalizar lista** while their device still has unsynchronized check or uncheck changes for that list? → A: Keep the list active, explain that changes are pending, and require a new selection after synchronization.
- Q: What should happen when both partners edit different details of the same item at the same time? → A: Reject the second edit, show the latest saved details, and let the partner review and retry.
- Q: When both partners edit the same template, which changes should require the second partner to review and retry? → A: Reject stale edits only for the same template item or template name. Preserve the draft and show the latest saved details for review.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organize shared purchases (Priority: P1)

Either partner creates and maintains multiple active lists, such as weekly groceries and furniture for a move. Both see what remains and what has been bought.

**Why this priority**: A shared, usable list is the foundation for every shopping trip.

**Independent Test**: With both accounts online, create two lists, add and edit items in each, check and uncheck items, and verify both partners see the same results.

**Acceptance Scenarios**:

1. **Given** a signed-in partner, **When** they create separate grocery and moving lists, **Then** both lists are available to both partners and their items remain separate.
2. **Given** an active list, **When** either partner adds an item with a name, optional quantity, measure, and note, **Then** both partners can see and edit those details and remove the item.
3. **Given** an item is pending, **When** either partner checks it, **Then** it appears among purchased items; unchecking it returns it to the pending items.
4. **Given** an item with a quantity, **When** the partner leaves its measure blank or selects a supported measure, **Then** the item can be saved; choosing **Otro** allows a custom measure.
5. **Given** an unauthorized person, **When** they try to view or change a list, **Then** access is denied.
6. **Given** both partners edit the same item from the same saved details, **When** one saves a new quantity and the other then saves a note, **Then** the second save is rejected and the second partner sees the new quantity alongside their draft and can review and retry.

7. **Given** both partners are viewing the same list online, **When** one checks an item, **Then** the other sees the row move and counts update without interacting with the app.

### User Story 2 - Reuse a shopping list (Priority: P2)

Partners maintain templates for recurring purchases and create independent lists from them. They can also save an existing list as a template.

**Why this priority**: Recurring shopping should not require entering the same items each time.

**Independent Test**: Create and edit a template, start two lists from it, and save another active list as a template; verify independence and unchecked starting states.

**Acceptance Scenarios**:

1. **Given** a template, **When** a partner creates a list from it, **Then** all template items and their details are copied and start unchecked.
2. **Given** a list created from a template, **When** either partner changes its items or the template separately, **Then** those changes do not alter the other or any other list created from it.
3. **Given** an existing list containing pending and checked items, **When** a partner saves it as a template and creates a new list from that template, **Then** all items are present and unchecked in the new list.
4. **Given** a template, **When** either partner edits or deletes it, **Then** both partners see the change and existing shopping lists remain intact.
5. **Given** both partners edit a template, **When** they save changes to different items or one renames the template while the other edits an item, **Then** both changes persist. If both edit the same item or both rename the template, the second save is rejected and the partner can review the latest saved details alongside their draft and retry.

### User Story 3 - Check items while offline (Priority: P1)

A partner can check and uncheck previously loaded items during a shopping trip without connectivity and synchronize those changes afterward.

**Why this priority**: Connectivity can be unreliable where shopping takes place.

**Independent Test**: Load a list, disconnect, toggle items, reconnect, and verify the other account sees the final synchronized state and any unresolved changes are explained.

**Acceptance Scenarios**:

1. **Given** a previously loaded list and no connection, **When** a partner checks or unchecks existing items, **Then** those changes are visible locally and indicated as awaiting synchronization.
2. **Given** pending changes, **When** connectivity returns and synchronization succeeds, **Then** the changes are reflected for both partners and the pending indication clears.
3. **Given** an offline check or uncheck and a partner's online edit to the same item's name, quantity, measure, or note, **When** the offline change reaches the server, **Then** its checked state is applied without overwriting the newer item details.
4. **Given** both partners change the checked state of the same item, **When** their changes reach the server, **Then** the last change received by the server determines the checked state.
5. **Given** a pending change to an item that was removed or whose list was finished, **When** synchronization is attempted, **Then** the app explains that the change could not be applied and does not recreate the item or list.
6. **Given** no connection, **When** a partner attempts to create or edit lists, item details, or templates, remove items, or finish a list, **Then** the app explains a connection is required and does not apply those actions.

### User Story 4 - Finish a shopping list (Priority: P2)

When a list has served its purpose, either partner finishes it. Finished lists are forgotten rather than archived.

**Why this priority**: Active lists should remain useful without becoming a shopping history.

**Independent Test**: Finish one fully checked list and another with unchecked items; verify both disappear for both partners and their templates remain available.

**Acceptance Scenarios**:

1. **Given** every item is checked and the list still matches the displayed version, **When** a partner selects **Finalizar lista**, **Then** the list and its items are removed immediately without a confirmation dialog.
2. **Given** one or more items are unchecked, **When** a partner selects **Finalizar lista**, **Then** a modal explains that the list is incomplete and offers **Volver a la lista** and **Finalizar lista**.
3. **Given** the incomplete-list modal and an unchanged list, **When** the partner returns, **Then** the list remains unchanged; **When** they choose to finish, **Then** the list and its items are removed.
4. **Given** a finished list made from a template, **When** a partner views templates, **Then** the original template remains available and no finished-list archive is created.

5. **Given** a partner adds or unchecks an item after the other partner viewed the list, **When** the other partner attempts to finish it or confirms an earlier prompt, **Then** the list stays active, the app refreshes it and closes any outdated prompt, and the partner must select **Finalizar lista** again.
6. **Given** a list with unsynchronized checks or unchecks on this device, **When** the partner selects **Finalizar lista**, **Then** the app explains that changes are pending and keeps the list active. After synchronization, the partner must select **Finalizar lista** again.

### Edge Cases

- A blank list, template, or item name cannot be saved; show a Spanish validation message and preserve entered data.
- An empty active list has no unchecked items; finishing it removes it immediately. Empty states explain how to add items or create lists and templates.
- Selecting **Otro** requires a nonblank custom measure; if no measure is chosen, no custom value is required. A measure can be selected without a quantity.
- Pending offline check changes survive a reload on the same signed-in device until synchronized or explicitly reported as impossible; failed synchronization remains visible and retryable.
- When the same item is toggled repeatedly offline, its most recent local state remains visible and is synchronized; state changes retain their order relative to other changes from that device.
- If a finish or edit fails, the list and entered details remain available and a Spanish error explains that the action did not succeed.
- If no authorized local copy exists offline, explain that a connection is needed to load the list. Cached data and pending changes must not be exposed to another account on a shared device.
- Signing out removes access to that account's local shopping data and pending changes; the app warns before sign-out if unsynchronized shopping changes would be discarded.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST provide a Spanish shopping area separate from tasks and the wish list, accessible to both signed-in partners, supporting multiple simultaneously active named lists.
- **FR-002**: Only the two authorized partners MUST be able to access shared lists and templates; both MUST have equal rights to create, view, edit, and remove their contents and finish lists.
- **FR-003**: Each list and template MUST have a nonblank name and contain independently manageable items; either partner MUST be able to add, edit, and remove items and rename lists and templates while online.
- **FR-004**: Each item MUST have a nonblank name and MAY have a quantity, measure, and note. Measure MUST be independently optional and offer **Unidades**, **Gramos**, **Kilogramos**, **Libras**, **Mililitros**, **Litros**, **Galones**, and **Otro**; **Otro** MUST accept a nonblank custom measure.
- **FR-005**: Active list items MUST have a checked or unchecked state. The app MUST display unchecked items together and checked items below them, and allow either partner to change either state.
- **FR-006**: The app MUST support creating, viewing, editing, and deleting shared named templates, creating a list from a template, and creating a template from all items of an existing list. Copying MUST preserve item details and create new list items unchecked.
- **FR-007**: Templates and lists made from them MUST be independent: later edits or deletion of one MUST NOT change or delete the other.
- **FR-008**: If this device has pending checked-state changes for the list, the app MUST explain that synchronization is pending, block finishing and require a new selection after synchronization. Before removing a list, the server MUST verify that it still matches the version shown when the partner selected **Finalizar lista**. If it changed, the app MUST refresh it and require a new selection. For an unchanged list with no local pending changes, **Finalizar lista** MUST immediately remove a fully checked list and its items. If any item is unchecked, it MUST first present a modal explaining the list is incomplete and offering to return or finish. Finishing MUST remove the list and items without archiving them or changing a template.
- **FR-009**: Previously loaded lists MUST be available offline to the authorized account, with a visible indication that their contents may be stale. Offline users MUST be able to check and uncheck existing items, with local changes visibly marked pending until synchronized.
- **FR-010**: Other shopping changes, including list or template creation and editing, item detail edits and removal, and finishing lists, MUST require connectivity and communicate that requirement in Spanish.
- **FR-011**: Pending checked-state changes MUST survive reloads for the same signed-in account and synchronize on reconnection. Failed synchronization MUST remain visible and retryable; changes that cannot be applied because the item or list no longer exists MUST be reported without recreating it.
- **FR-012**: If a template name changed since renaming began, the server MUST reject the stale rename. If shopping or template item details changed since editing began, the server MUST reject the stale edit even for different fields. For either conflict, the app MUST show the latest saved details, preserve the draft and allow review and explicit retry. Changes to other template items or to the template name alone MUST NOT block an item edit. Item changes alone MUST NOT block a rename. A checked-state change alone MUST NOT cause this conflict. A synchronized checked-state change MUST preserve the latest saved item details. For competing checked-state changes, the last change received by the server MUST win. Changes from one device MUST retain their local order.
- **FR-013**: Shopping snapshots and pending changes MUST be scoped to the authorized account and unavailable after sign-out or to another account. Before sign-out would discard unsynchronized changes, the app MUST warn the user and allow them to cancel sign-out.
- **FR-014**: All controls, validation, empty states, connectivity, and error messages MUST be in Spanish and usable on mobile, by keyboard, and with assistive technology. Failed saves MUST preserve entered information for retry.
- **FR-015**: Shopping lists and templates MUST NOT create task notifications or reminders. Sections, shopping history, and automatic recurring list creation are outside this feature's scope.

- **FR-016**: While Compras is visible and online, the app MUST automatically display the other partner’s saved changes to lists, items, counts and templates without a page reload, update button, navigation or focus change. Preserve drafts and pending checks. On return or reconnection, fetch the latest state automatically.

### Key Entities

- **Shopping list**: A named shared, temporary collection of shopping items, active until finished.
- **Shopping item**: A named item with optional quantity, measure and note, and a checked state within its list.
- **Shopping template**: A named reusable collection of item details, independent of active lists and without a shopping trip's checked states.
- **Pending checked-state change**: An account-scoped offline change awaiting synchronization or an explanation that it cannot be applied.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a usability walkthrough, both partners independently create a named list and add three items in under two minutes each.
- **SC-002**: In two-account tests, all tested list, item, and template changes are visible to the other partner automatically while Compras stays visible and online, without interaction, without affecting unrelated lists or templates.
- **SC-003**: In offline trials, both partners can check and uncheck previously loaded items, reload the list, reconnect, and see every applicable final state synchronized; unavailable targets are reported in every tested case.
- **SC-004**: All tested unchanged complete lists finish without confirmation; all tested unchanged incomplete lists offer return or finish, and finished lists no longer appear for either partner. Every finish attempt with local pending changes or a stale list keeps the list active until the partner retries.
- **SC-005**: Both partners can create a reusable template from a mixed-status list and start a new list with every copied item unchecked in under two minutes each.
- **SC-006**: Core flows are completed using a mobile viewport, keyboard, and assistive technology, and all tested unauthorized access attempts are denied.

## Assumptions

- The existing two separately authenticated partners are the only users; shared access and normal use remain within existing free-tier operating constraints.
- Lists and templates have no sections, prices, history, automatic schedules, or shopping-specific notifications in this release.
- Quantity is an optional free-form value so it can express practical amounts; measure is optional even when a quantity is present.
- Templates can be created directly, renamed, edited, and deleted; deleting one does not affect lists already created from it.
- An empty list is treated as complete for finishing purposes. Removing individual items and deleting templates are online actions; confirmation behavior for those actions can follow existing app conventions.
- The normal task-board offline behavior is unchanged. Shopping check-off adds a limited offline mutation capability rather than general offline editing.
- Offline availability depends on a previously authorized local copy; clearing device data can remove that copy and any unsynchronized changes.
