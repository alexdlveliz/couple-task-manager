# Contract: Task board API

## Access and response shape

Use the existing Firebase bearer authentication and provisioned-partner checks. Both partners can act on shared tasks. A task that is missing or belongs privately to the other partner follows the same `404 TASK_NOT_FOUND` contract. Use the existing Spanish error envelope and no-store behavior.

| Request | Behavior |
| --- | --- |
| `GET /api/tasks` | Existing authorized snapshot `{ tasks, revision }` and audience ETag `"board-r<revision>"`. A matching conditional request returns 304. Task statuses are `todo` or `completed`. |
| `POST /api/tasks` | Existing create payload and save result. The Worker creates in `todo`. |
| `PUT /api/tasks/:id` | Existing replacement payload and save result. Accepts only `todo` and `completed`. Editor reopening sets `todo`. |
| `PATCH /api/tasks/:id` | Quick status change. Accepts exactly `{ "status": "completed" }` or `{ "status": "todo" }`. Returns 200 with `{ task, revision }` from the saved row and caller audience. Missing, malformed, retired, or extra fields follow the existing 400 validation contract. Item route Allow includes PUT, PATCH and DELETE. |
| `DELETE /api/tasks/:id` | Existing authorized delete. Returns 200 with `{ revision }`. Removes the row and ends future overdue eligibility. |

## Quick completion consistency

- Authorize and classify the transition against the current row within the same D1 batch that changes status, advances revisions and queues events. A successful change sets only status and the edit timestamp. Derive the notification inputs from the current title, assignment, visibility and deadline.
- On the first transition, both shared-task recipients or the sole private creator are addressed under existing settings. Repeating a request for the current status returns the current state and caller revision without a new write or event. Reopening a shared task follows existing status-change notification rules. A deleted row cannot be recreated by a retry.
- Changes add one to affected audience revisions. Private changes leave the other partner’s conditional read valid. The deleted or completed row is reflected by the next full snapshot.
- Reuse the client's existing authenticated request, session cancellation and refresh paths. A mutation response is enough to establish a required revision and report confirmation. Persist the full authorized snapshot fetched through synchronization. On unconfirmed network errors refresh before retrying and display a Spanish message.
