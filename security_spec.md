# SmartGym Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`workouts`, `workoutPlans`, `workoutSessions`, `workoutHistory`, `settings/preferences`, `personalRecords`, `machines`) belongs strictly to the authenticated user whose `request.auth.uid == userId`.
2. Unauthenticated requests (`request.auth == null`) are unconditionally denied for all reads and writes.
3. No user can read, list, create, update, or delete any document under another user's `{userId}` path.
4. `uid`, `email`, and `createdAt` cannot be forged or mutated to hijack ownership.
5. `createdAt` and `updatedAt` (and `completedAt` on `workoutHistory` / completed `workoutSessions`) must equal `request.time` (Firestore server timestamps).
6. Workout configurations must contain valid 4-pin maps (`pins.size() == 4`), valid `workoutName` (2–60 chars), valid `machineId`, and valid `targetMuscleGroup`; multi-exercise configurations support 1–12 exercise entries.
7. Workout sessions are state-machine locked: once a session reaches `COMPLETED` or `CANCELLED`, further updates are unconditionally rejected (`PERMISSION_DENIED`) to guarantee idempotency and audit integrity.
8. Completed workout history documents are immutable once written (`allow update: if false`).
9. Shadow/ghost fields are strictly rejected via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: `get /users/userA` with `auth = null`.
2. **Cross-User Profile Read**: `get /users/userB` signed in as `userA`.
3. **Cross-User Workout Write**: `create /users/userB/workouts/w1` signed in as `userA`.
4. **UID Spoofing on Create**: `create /users/userA/workouts/w1` signed in as `userA` with `uid: "userB"`.
5. **Shadow Field Injection on Profile**: `create /users/userA` with extra `isAdmin: true`.
6. **Shadow Field Injection on Workout Update**: `update /users/userA/workouts/w1` adding `systemVerified: true`.
7. **Immutable `createdAt` Tampering**: `update /users/userA/workouts/w1` modifying `createdAt`.
8. **Client-Clock Timestamp Spoofing**: `create /users/userA/workouts/w1` with `createdAt: "2020-01-01T00:00:00Z"` instead of server timestamp.
9. **Path ID Poisoning**: `create /users/userA/workouts/invalid$id!` with disallowed characters or >128 chars.
10. **Invalid Workout Pin Array Length**: `create /users/userA/workouts/w1` with `pins: []` (must be 4 pins).
11. **Oversized `workoutName` Resource Poisoning**: `create /users/userA/workouts/w1` with `workoutName` of 500 chars (>60 max).
12. **Blanket Collection Group / Root Read**: `list /users` signed in as `userA`.
13. **Terminal Session Mutation**: `update /users/userA/workoutSessions/s1` when `existing.status == 'COMPLETED'` or `'CANCELLED'`.
14. **Workout History Forgery/Edit**: `update /users/userA/workoutHistory/h1` signed in as `userA`.
15. **Cross-User Workout Plan Write**: `create /users/userB/workoutPlans/p1` signed in as `userA`.
16. **Paired Device Secret Exposure / Cross-User Device Control**: `/users/{userId}/devices/{deviceId}` stores only `deviceSecretHash` (64-char SHA-256 hex) and belongs strictly to `userId`; browser users cannot invoke `/api/devices/esp32/*` routes without per-device HMAC-SHA256 verification.
17. **AI Coach Message Tampering**: `/users/{userId}/coachMessages/{messageId}` is strictly owner-only and immutable after creation (`allow update: if false`).
18. **RTDB Device Isolation (`database.rules.json`)**: Users may only read devices where `ownerUid === auth.uid`, cannot forge `telemetry` or `acknowledgements` (`auth.token.deviceId === $deviceId` required), and may trigger `eStopEngaged: true` only on owned devices.
19. **Cross-User Workout Card Isolation**: `/users/{userId}/workoutCards/{cardId}` is strictly owner-only (`request.auth.uid == userId`), enforces `uid == request.auth.uid`, valid status (`active`/`draft`/`archived`), `version >= 1`, `request.time` timestamps, and rejects shadow fields.
20. **Immutable Card Snapshot Tampering**: `sourceCardId`, `sourceCardVersion`, `sourceCardName`, and `configSnapshot` on `/users/{userId}/workoutSessions/{sessionId}` cannot be mutated on `update` after session creation, guaranteeing card edits never retroactively alter active or completed sessions.

