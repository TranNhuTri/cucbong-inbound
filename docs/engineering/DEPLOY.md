# Deploy runbook (Render + Neon)

Hosted setup from `docs/plan/M4-MULTI-USER-DEPLOY.md` (T7). Blueprint: `render.yaml`. Rules: `SECURITY.md`.
Never paste a real connection string, password or token into a file, a commit, a PR or chat. Placeholders only.

Items marked **(verify)** are expected behaviour from vendor docs that has not been checked on the real accounts yet. The Neon items were checked on 2026-12-15 and are filled in; the Render items remain open.

## 1. First deploy

### 1.1 Neon (database)
1. Create a project in the **Singapore** region (D12). Postgres 16 or newer.
2. Create two roles in the Neon console (Roles): `cucbong_migrate` and `cucbong_app`. Use long generated passwords (`node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`, hex only so the URL stays valid). Keep them in a password manager.
3. Databases, Add database: name `cucbong`, owner `cucbong_migrate` (checked 2026-12-15, the console offers the owner dropdown). The default database `neondb` stays unused.
4. In the Neon SQL editor, as the owner, run the same grants as `docker/postgres/init/01-roles.sh`:
   ```sql
   REVOKE ALL ON DATABASE cucbong FROM PUBLIC;
   GRANT CONNECT ON DATABASE cucbong TO cucbong_app;
   ALTER SCHEMA public OWNER TO cucbong_migrate;
   GRANT USAGE ON SCHEMA public TO cucbong_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE cucbong_migrate IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cucbong_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE cucbong_migrate IN SCHEMA public
     GRANT USAGE, SELECT ON SEQUENCES TO cucbong_app;
   ```
5. Connection strings (direct, not pooled, unless the pooled one is verified to work with migrations):
   - app: `postgresql://cucbong_app:PASSWORD@HOST/cucbong?sslmode=require`
   - migration: `postgresql://cucbong_migrate:PASSWORD@HOST/cucbong?sslmode=require`
6. D17: look for an IP allowlist in the Neon project settings. If the free plan has none, the long passwords are the only barrier. Write the result in section 6.

### 1.2 Render (server and web)
1. Render workspace with the owner only (R3). Do not invite anyone.
2. New, Blueprint, connect the GitHub repo, branch `main`. Render reads `render.yaml` and creates the service `cucbong-inbound` in Singapore.
3. When asked for the `sync: false` values, enter:
   - `DATABASE_URL`: the **app** connection string.
   - `APP_ORIGIN`: `https://<service>.onrender.com` exactly as Render shows it (no trailing slash). If the name was taken, Render adds a suffix: use the real URL.
4. Run the first migration from your own machine, with the **migration** string only in that terminal session (not in any file):
   ```
   MIGRATION_DATABASE_URL='postgresql://cucbong_migrate:PASSWORD@HOST/cucbong?sslmode=require' pnpm --filter @cucbong/server db:migrate
   ```
   The server never migrates itself and the app role cannot (decision D5).
5. Create the first manager. Same way, with the **app** string:
   ```
   DATABASE_URL='postgresql://cucbong_app:PASSWORD@HOST/cucbong?sslmode=require' APP_ORIGIN='https://<service>.onrender.com' pnpm --filter @cucbong/server create-manager --email <email> --name "<name>"
   ```
   It prints a one-time link (48 hours). Open it and set the password.
6. Check `https://<service>.onrender.com/api/health` returns `{"ok":true,...}`, then sign in.

### 1.3 GitHub (D19)
Settings, Branches, rule for `main`: require a pull request, require the `check` status from the CI workflow, no direct pushes. Render's `autoDeployTrigger: checksPass` then deploys only commits whose checks passed **(verify it behaves this way on a push to `main`)**.

### 1.4 Extension
Build with the hosted address and load or publish it:
```
VITE_SERVER_URL=https://<service>.onrender.com pnpm --filter @cucbong/extension build
```
Output: `apps/extension/.output/chrome-mv3` (load unpacked), or zip it for the Chrome Web Store (unlisted). Each user then pairs it from the web app.

Notes (2026-12-15):
- The address saved by pairing (`chrome.storage`) wins over the build value. After rebuilding with a new `VITE_SERVER_URL`, re-pair from Settings, edit the server field in the popup, or remove and reload the extension. Make sure Chrome loads `.output/chrome-mv3`, not the `pnpm dev` build in `.output/chrome-mv3-dev` (defaults to localhost).
- Chrome Web Store (unlisted): one-time developer fee, zip from `pnpm --filter @cucbong/extension exec wxt zip` with `VITE_SERVER_URL` set, version from `apps/extension/package.json`. The listing needs an English description, reasons for `storage`, `alarms`, `downloads` and the host permissions, at least one 1280x800 screenshot (JPEG or 24-bit PNG, no alpha, personal data masked) and a privacy policy URL.
- The browser may flag a new `onrender.com` page as "deceptive" because it has a login form. Report it as a false positive to Google Safe Browsing; a custom domain avoids it long term.

## 2. Update and roll back
- **Update:** merge a PR into `main` with CI green. Render deploys by itself. If the PR adds a migration (`apps/server/drizzle/`), run `db:migrate` (step 1.2.4) **before** merging when the migration only adds things, so the old code keeps working; the new code then finds its tables.
- **Roll back code:** Render dashboard, service, Events or Deploys, pick the last good deploy, Rollback. Then revert the bad commit on `main` by PR so the next deploy does not bring it back.
- **Roll back a migration:** there are no down migrations. Use Neon's restore window (section 5) only for a mistake made in the last hours, and write the fix as a new migration.

## 3. Users (the manager does this in the web app)
- **Add:** Users, create account, send the 48-hour invite link.
- **Remove / leaver:** disable the account (its sessions and extension token stop at once), then **change the shared 1688 password** by hand (R7). This app cannot do that.
- **Lost access:** the manager issues a new link (it cancels the previous one). If the only manager is locked out, run `create-manager` again with the same email (step 1.2.5).

## 4. Secrets
- **Rotate a DB password:** change it in the Neon console, update `DATABASE_URL` in Render (Environment), redeploy. Do the migration role the same way, only on your machine.
- **Suspected leak (connection string, Render access):** rotate both DB passwords first, then check Render's workspace audit log, then disable users that should not have access. Sessions live in the database, so to cut every session delete the rows of the sessions table through a migration-role SQL session.
- **Logs:** Render shows logs unredacted. The app logs ids only (R4). If something personal shows up in a log, fix the code and note it here.

## 5. Data and backups (D13)
- **No scheduled backup.** The exported Excel is the record. Orders can be re-imported from 1688; staff inputs not yet exported are lost if the database is lost.
- **Neon restore window:** free plan about 6 hours of history (checked 2026-12-15: the Backup & Restore page says 6 hour history window). For a recent mistake: Neon console, Restore, pick a time before the mistake. This rewinds the whole database, including other people's work since then, so tell the staff first.
- **Export often:** ask staff to export the Excel after finishing an order.

## 6. Limits and measurements
Fill in during the first deploy.

| Item | Expected | Measured / checked |
| --- | --- | --- |
| Render wake-up after 15 min idle | about 1 min | |
| Neon first query after 5 min idle | a few seconds | |
| Neon IP allowlist on free | none (D17) | None. Settings, Networking says the plan does not support IP allowlists (2026-12-15). |
| Neon restore window on free | 6 h | 6 h (2026-12-15) |
| Render real client IP header (`X-Forwarded-For`, last entry, `SECURITY.md`) | last entry is the client | |
| Render free: preDeployCommand | not offered (migrations are manual) | |

- **Neon 1 GB or CU-hours used up:** writes fail. Check usage in the Neon console monthly. Free the space (old orders by the manager) or move to a paid plan (D14).
- **Render 750 free hours:** one service uses about 720 a month, so there is no room for a second free service.
- **Cold start:** the extension and web already show "server is waking up" and retry (T5). If the measured wake-up is much longer than a minute, raise the extension timeouts.
