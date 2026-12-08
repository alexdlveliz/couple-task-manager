# Bucket list data model

## Entry

A shared entry has a client-generated UUID, required trimmed title and fixed category, optional trimmed description and budget note, ordered links, and server-assigned creation time. Each link has an absolute HTTP or HTTPS URL and an optional trimmed display label. Its address supplies the fallback label.

A null completion time identifies a pending entry. Completion sets that time once, reopening clears it, and edits preserve it. Pending entries sort by creation time and completed entries by completion time, both descending with descending ID as the tie-breaker.

Deletion removes entry content, retaining only the retired UUID to reject replayed creates.

## Revision and offline copy

D1 maintains a separate shared revision in the entry write transaction. The browser holds at most one complete bucket snapshot per Firebase project and UID, with a revision and an ordered collection of entries for display. Account invalidation removes both local feature snapshots and advances the write generation so delayed responses cannot restore them.
