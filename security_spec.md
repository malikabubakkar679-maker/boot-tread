# Firestore Security Specification — TradeVision AI

## 1. Data Invariants
1. A `TraderProfile` at `/users/{userId}` may only be read (`get`), created, or updated by the authenticated user whose `request.auth.uid == userId`.
2. Collection-wide listing (`allow list`) on `/users` is strictly denied (`false`) to prevent enumeration of user emails and mobile numbers.
3. Document creation must enforce exact required/allowed keys (`hasAll` + `hasOnly`), valid string sizes, regex-checked `uid` and `mobileNumber`, bounded `preferredMarkets` array (`1..6` items from the static market category allowlist), and server-enforced timestamps (`createdAt == request.time`, `updatedAt == request.time`).
4. Profile updates must keep `uid` and `createdAt` immutable and update only allowlisted mutable fields (`fullName`, `mobileNumber`, `tradeAllMarkets`, `preferredMarkets`, `onboardingCompleted`, `email`, `updatedAt`).

## 2. Adversarial Payloads Tested Against Rules
1. Unauthenticated read/write to `/users/uid123` -> `PERMISSION_DENIED`
2. Cross-user `get` or `update` (`/users/otherUid` by `uid123`) -> `PERMISSION_DENIED`
3. Collection `list` query on `/users` by signed-in user -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true` or `role: "admin"`) on create/update -> `PERMISSION_DENIED`
5. Spoofed `uid` inside document body differing from path `{userId}` -> `PERMISSION_DENIED`
6. Oversized `fullName` (> 80 chars) or empty `fullName` (< 2 chars) -> `PERMISSION_DENIED`
7. Invalid `mobileNumber` format (`"abc"` or > 24 chars) -> `PERMISSION_DENIED`
8. Unbounded or invalid `preferredMarkets` array (`size > 6` or `["unknown_market"]`) -> `PERMISSION_DENIED`
9. Client-spoofed `createdAt` / `updatedAt` not matching `request.time` -> `PERMISSION_DENIED`
10. Mutating `createdAt` or `uid` on update -> `PERMISSION_DENIED`
11. Poisoned path variable ID exceeding 128 chars or containing invalid symbols -> `PERMISSION_DENIED`
12. Delete attempt on `/users/{userId}` -> `PERMISSION_DENIED`
