# ADR 0016 — Time-bound HMAC admin sessions

**Date:** 2026-12-09  
**Status:** Accepted

## Context

Admin password sessions previously used a deterministic `SHA-256("stuti-admin-v1|" + password)` cookie value. That design:

- Never expired until cookie Max-Age (30 days) or logout.
- Accepted the raw admin password as a Bearer token.
- Compared passwords with non-constant-time equality.

## Decision

1. Issue **v2** session cookies: `v2.<exp>.<nonce>.<HMAC-SHA256>`.
2. Cookie Max-Age reduced to **7 days**; expiry is also enforced in the token.
3. Accept legacy v1 tokens temporarily so existing cookies keep working until expiry/logout.
4. Reject raw passwords in `Authorization: Bearer`.
5. Validate Origin / Sec-Fetch-Site on login.
6. Cap JSON body sizes for login, report, oembed, and publish.
7. Keep cookies `HttpOnly; Secure; SameSite=Lax`.

## Consequences

- Users with old cookies remain signed in until natural expiry; new logins get v2 tokens.
- Clients that sent the raw password as Bearer must use the session cookie (Admin UI already does).
- Remaining risk: no server-side revocation list without KV/D1; logout only clears the cookie on that browser.
