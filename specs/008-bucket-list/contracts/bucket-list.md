# Bucket list API and UI contracts

All routes use Firebase bearer authentication and the two-partner authorization check. Responses are non-cacheable. Errors use the existing envelope and Spanish messages.

| Method | Path | Request and success response |
| --- | --- | --- |
| GET | `/api/bucket-list` | Returns `{ revision, entries }` and ETag `"bucket-r<revision>"`. A matching `If-None-Match` returns 304. |
| POST | `/api/bucket-list` | Takes details plus `id`. Returns 201 and `{ revision }`. Retrying a live ID returns 200 without replacing the entry. A retired ID returns 404. |
| PUT | `/api/bucket-list/:id` | Takes all editable details and returns `{ revision }`. |
| PUT | `/api/bucket-list/:id/completion` | Takes `{ completed: boolean }` and returns `{ revision }`. Repeating the current state preserves the revision and completion time. |
| DELETE | `/api/bucket-list/:id` | Permanently removes the entry and returns `{ revision }`. |

Editable details are `title`, `category`, optional `description`, optional `budget`, and `links` with `url` and optional `label`. Categories are `viajes`, `comida`, `lugares`, `planes`, and `compras`. Snapshots add `id`, `createdAt`, and nullable `completedAt` to each entry. Invalid fields return 400. Missing entries return 404. Unauthorized requests return 401 or 403. JSON bodies are limited to 64 KiB.

The browser follows the [UI design](../ui-design.md). It refreshes on entry, reconnect, focus, visibility, after mutations, and every 15 seconds while visible. Offline and failed reads use a stale notice and disable mutation.
