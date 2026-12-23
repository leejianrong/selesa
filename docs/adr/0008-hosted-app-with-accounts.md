# ADR-0008: Hosted app with accounts on our own Node server

Date: 2026-12-23. Status: accepted. Extends ADR-0002, which kept the tool static.

## Context

The owner wants people to sign in, keep their bodies and, as designers, upload
apparel designs. They chose our own server over a hosted service, in TypeScript,
running on SQLite or Postgres.

## Decision

One Node server using Hono serves the built app and `/api`. Better Auth handles
accounts and sessions: we do not write password or OAuth code ourselves. Queries
go through Kysely, so one code path serves SQLite (`better-sqlite3`) and Postgres.
The 3D tool stays in the browser and works without an account.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Supabase | The owner chose our own server |
| Fastify | Fine too; Hono takes the web requests Better Auth speaks, with no adapter |
| Sign-in written here | Easy to get wrong, and the library covers the providers asked for |

## Consequences

- We now hold personal data: email addresses and body measurements. The privacy
  note must say so, and ADR-0002's "no personal data" holds only for guests.
- A server needs hosting, backups and patching. The static deploy (ADR-0002)
  cannot run it.
- Accounts are for adults: sign-up asks for an 18+ confirmation.
