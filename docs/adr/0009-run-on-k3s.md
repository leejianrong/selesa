# ADR-0009: The hosted app runs on k3s

Date: 2026-12-23. Status: accepted. Replaces Cloudflare Pages (ADR-0002) as the
deploy target.

## Context

The owner will run the app with accounts on their own k3s, on a home or private
network. It is not deployed yet.

## Decision

One container image, and Kustomize overlays for SQLite or Postgres. One copy of
the app: uploads are files on its volume. Traefik (built into k3s) serves it.
Secrets are created on the cluster and never committed.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Helm chart | Templating we do not need for one app and two variants |
| Several app copies | Needs shared or object storage for uploads; no need yet |

## Consequences

- An update stops the app for a few seconds.
- Plain HTTP by default: passwords cross the network unencrypted until a
  certificate is added. Google and Microsoft sign-in need HTTPS.
- Backups stay on the same cluster until copied off it.
