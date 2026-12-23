#!/bin/sh
# Creates the app's secret on the cluster kubectl points at, once. Nothing is written to disk.
set -eu
kubectl create namespace selesa --dry-run=client -o yaml | kubectl apply -f -
if kubectl -n selesa get secret selesa-secret >/dev/null 2>&1; then
  echo "selesa-secret already exists; leaving it." >&2
  exit 0
fi
kubectl -n selesa create secret generic selesa-secret \
  --from-literal=AUTH_SECRET="$(openssl rand -hex 32)" \
  --from-literal=POSTGRES_PASSWORD="$(openssl rand -hex 24)"
