# Running on k3s

Not deployed. Publishing the image and applying it wait for the owner's yes.

The manifests are checked in CI by rendering them, and the image by building it.
**They have not been applied to a cluster.**

## Choose a database

| Overlay | Data | Pick it when |
|---|---|---|
| `deploy/k8s/sqlite` | One volume | A few people; least to run |
| `deploy/k8s/postgres` | Postgres in the cluster, plus a volume for uploads | You expect more, or want Postgres |

Moving data from one to the other is not built, so choose before real use.

## First time

1. Publish the image: GitHub, Actions, **Publish image**, run on `main`. The
   package starts private; make it public, or give the cluster a pull secret.
2. Set the address people will type in
   [kustomization.yaml](../deploy/k8s/base/kustomization.yaml) (`APP_URL`). It
   must match exactly or sign-in is refused. Point that name at the cluster.
3. With `kubectl` pointed at the cluster:

   ```bash
   scripts/k8s_secret.sh
   kubectl apply -k deploy/k8s/sqlite   # or deploy/k8s/postgres
   kubectl -n selesa rollout status deploy/selesa
   ```

## Update

Publish the image again, then:

```bash
kubectl -n selesa rollout restart deploy/selesa
```

The app is down for a few seconds.

## Backups

Each night at 03:17 (cluster time) the `backup` job writes the database and the
uploads to the `backups` volume and keeps 14 days. That volume is on the same
cluster: copy it elsewhere. Run one now:

```bash
kubectl -n selesa create job --from=cronjob/backup backup-now
```

## HTTPS

Without it, passwords cross your network unencrypted, and Google and Microsoft
sign-in will not work. Add a certificate to the ingress and set `APP_URL` to the
`https` address.

## More than one node

The backup job shares the app's volume, which k3s's default storage ties to one
node. Keep it to one node, or change the storage class.
