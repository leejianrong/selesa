# ADR-0002: Static, browser-only app on three.js

- Status: Accepted
- Date: 2026-12-22
- Deciders: leejianrong

## Context

The tool should be public, cheap to run, private, and usable on phones.

## Decision

TypeScript, Vite and three.js, deployed as static files to Cloudflare Pages.
Offsets are exported offline and blended on the CPU into one vertex buffer.
State lives in the URL. No server, accounts or database.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Python model server (run Anny per request) | Hosting cost, latency, user data leaves the device |
| GPU morph targets in three.js | Hundreds of combined targets; CPU blending of one mesh is simpler |
| Game engine web export | Large download, weak on phones |

## Consequences

Near-zero running cost and nothing sensitive stored. We must port the blending
logic to TypeScript and test it against Anny. Selling apparel later will need a
backend.
