# SENTRIX AI Security Specification & Payload TDD

## 1. Data Invariants
1. **Identity Isolation**: Every user profile (`/users/{userId}`) and paper portfolio (`/portfolios/{userId}`) is strictly readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Scoped Research Ownership**: Every document in `researchRuns`, `trustAudits`, and `shockEvents` must carry `ownerId == request.auth.uid` on creation, preserve `ownerId` and `createdAt` immutably on update, and enforce `resource.data.ownerId == request.auth.uid` on `get`, `list`, `update`, and `delete`.
3. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time` (server timestamp) so clients cannot backdate forecasts or tamper with Brier score histories.
4. **Terminal Forecast Locking**: Once a `ResearchRun` reaches `status == 'RESOLVED'` with a ground-truth `revealedOutcome` and `brierScore`, no client update can alter the forecast probabilities or outcome.
5. **Bounded Volumetric Limits**: All string fields have strict `.size()` upper bounds, document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and portfolio `watchlist` (`<= 30`) and `positions` (`<= 25`) arrays are strictly bounded.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Profile**: `{ uid: "u1", ..., isAdmin: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` writing `/users/u1` -> Blocked by `email_verified == true`.
3. **Cross-Tenant Research Read (`get` / `list`)**: User B listing `researchRuns` without `where('ownerId', '==', uidB)` -> Blocked by `resource.data.ownerId == request.auth.uid`.
4. **Owner Spoofing on Create**: User A creating a `researchRun` with `ownerId: "userB"` -> Blocked by `incoming().ownerId == request.auth.uid`.
5. **Backdated Forecast Timestamp**: Creating a `researchRun` with `createdAt: "2020-01-01T00:00:00Z"` -> Blocked by `incoming().createdAt == request.time`.
6. **Resolved Forecast Tampering**: Updating `outperformProbability` on a `researchRun` where `existing().status == 'RESOLVED'` -> Blocked by terminal state lock.
7. **ID Poisoning**: Creating `/researchRuns/<1500-char-string>` or `../evil` -> Blocked by `isValidId(runId)`.
8. **Payload Exhaustion (Denial of Wallet)**: Sending a 500KB `summaryThesis` or 100-item `positions` array -> Blocked by `.size() <= 4000` and `positions.size() <= 25`.
9. **Immutable Field Mutation**: Changing `ownerId` or `createdAt` during an `update` on `researchRuns` -> Blocked by `incoming().ownerId == existing().ownerId` and `affectedKeys().hasOnly(...)`.
10. **Negative Cash / Invalid Capital**: Setting `cashBalance: -50000` or `maxPositionPct: 250` on `/portfolios/{userId}` -> Blocked by numeric range checks.
11. **PII Blanket Read**: User B attempting `get(/users/userA)` -> Blocked by `isVerifiedOwner(userId)`.
12. **Type Poisoning**: Passing a boolean `outperformProbability: true` or string `watchlist: "AAPL"` -> Blocked by `is number` / `is list` checks inside `isValid*()`.
