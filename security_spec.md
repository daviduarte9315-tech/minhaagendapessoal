# Security Specification - Agenda Pessoal

## Data Invariants
1. An event cannot exist without a valid `ownerId` that matches the authenticated user.
2. Event `startTime` must be a valid timestamp.
3. `ownerId` and `createdAt` are immutable after creation.
4. Users can only read and write their own profile and events.

## The "Dirty Dozen" Payloads (Deny cases)
1. **Unauthenticated create**: Try to create an event without being logged in.
2. **Identity Spoofing**: Create an event with someone else's `ownerId`.
3. **Ghost Field Update**: Update an event with a field not in the schema (e.g., `admin: true`).
4. **PII Leak**: Read another user's private profile data.
5. **ID Poisoning**: Use a 1.5KB string as an `eventId`.
6. **State Shortcutting**: Update an event's `ownerId` to transfer ownership.
7. **Junk Data**: Send a title longer than 500 characters.
8. **Invalid Type**: Send `startTime` as a boolean.
9. **Atomic Failure**: (N/A for this simple schema)
10. **Query Scrape**: Attempt to list all events without an `ownerId` filter.
11. **Immutability Breach**: Change `createdAt` on update.
12. **Malicious ID Match**: Use an ID with special characters like `/` or `..`.

## Test Runner (Logic Check)
The `firestore.rules` will be designed to block all the above.
