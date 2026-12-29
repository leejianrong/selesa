# Deploying to Cloudflare Pages

Not deployed yet. Nothing goes public without the owner's explicit yes, and not
until the whole MVP is done.

## Set up once

None of these steps publishes anything.

1. Make a free Cloudflare account and copy its account ID.
2. Create the Pages project, with `main` as the production branch:

   ```bash
   npx wrangler@4.177.0 login
   npx wrangler@4.177.0 pages project create selesa --production-branch main
   ```

   If the name is taken, pick another and change `--project-name` in
   [deploy.yml](../.github/workflows/deploy.yml).
3. Create an API token with the permission **Account, Cloudflare Pages, Edit**.
4. In GitHub, under Settings, Secrets and variables, Actions, add
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

Do not connect the repository in Cloudflare's dashboard: that deploys on every
push. Leave Web Analytics off: the privacy note says there is none.

## Publish

In GitHub: Actions, Deploy, **Run workflow** on `main`. Or:

```bash
gh workflow run deploy.yml --ref main
```

It runs the tests, builds and uploads `dist/`.

## After the first deploy

- Open the address in Chrome and Safari, on a phone and a computer.
- On the phone, add `?speed` to the address ([checks](TASKS.md#owners-checks)).
- To take it down, delete the Pages project.
