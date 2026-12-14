# React + TypeScript + Vite

## Set up the first superadmin

Use the Supabase project configured for the deployment you want to administer. If preview and production share a Supabase project, an account grant applies to both deployments once they include the admin page.

1. In Supabase, open **SQL Editor → New query**, paste the [superadmin migration](supabase/migrations/20261214000000_superadmins.sql), and run it.
2. In **Authentication → Users**, copy the **User UID** of the account you want to grant access to. You can use your current Google account or create a dedicated staff account under **Add user**.
3. Run the following in **SQL Editor**, replacing `YOUR_USER_UID` with the UID you copied.

   ```sql
   insert into public.superadmins (user_id)
   values ('YOUR_USER_UID')
   on conflict (user_id) do nothing;
   ```

4. Open `/admin/login` on the deployed app and choose **Continue with Google** or enter your email and password. The page should show **Superadmin access is active**. Use `/login` for the player session. Both sessions can stay signed in on the same browser, even when they use the same account.

Google uses the existing `/auth/callback` redirect for the web app and the existing native redirect for iOS and Android.

To revoke a role grant, run `delete from public.superadmins where user_id = 'USER_UID';` in SQL Editor. The database helper `public.is_superadmin()` checks the caller’s current grant. Use it in database policies for future staff tools.

## Set up feedback and the support inbox

1. In the Supabase project used by the deployment, run the [support inbox migration](supabase/migrations/20261214010000_support_inbox.sql) in **SQL Editor** after the superadmin migration. It creates the submissions table and private `support-attachments` bucket.
2. In **Vercel → Settings → Environment Variables**, set `SUPABASE_SERVICE_ROLE_KEY` for the deployment environment using the Supabase server key from the same project. Keep the variable server-only. The submission endpoint uses it to save requests and upload screenshots.
3. Optionally set `SUPPORT_RESEND_API_KEY`, `SUPPORT_EMAIL_FROM` (a verified Resend sender), and `SUPPORT_EMAIL_TO` (the inbox you monitor). Email notifications contain the submission reference. Submissions appear in the superadmin inbox even if email delivery fails.
4. Redeploy the branch after adding environment variables. Follow **Feedback** in the landing footer to `/feedback` and send a submission, then sign in at `/admin/login` and open **Support inbox**. Check that you can open the submission and change its status. Help requests and problem reports appear in the same inbox.

The public submission endpoint allows five attempts per hour per client IP. It stores a keyed hash for rate limiting. Screenshots are limited to 2 MB and can be opened by superadmins through short-lived links. Help requests require an email address for replies. Problem reports accept an optional email and include the app version and browser.

To test Feedback, Help, and Report a problem locally, set `VITE_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY` for the same project in your ignored `.env` or `.env.local`. Run `npm run dev`, then open `http://localhost:5173`. Your submissions go to that Supabase project's support inbox.

## Set up the superadmin dashboard

1. Run the [admin dashboard migration](supabase/migrations/20261214020000_admin_dashboard.sql) in the deployment's Supabase project after the superadmin and support inbox migrations.
2. Use the same server-only `SUPABASE_SERVICE_ROLE_KEY` as the support endpoint. For local test account creation, put the key in your ignored `.env` or `.env.local` and run `npm run dev`. Open `http://localhost:5173/admin` once the dev server is ready.
3. Open `/admin` to view the account roster, couples, support inbox, and recent account and couple changes. The roster lets you edit a display name, and the couples view lets you rename a home.
4. In **Accounts → Create test account**, use a reserved email such as `alex@example.test` and a strong test password. The tool confirms the synthetic account through Supabase Auth. Sign in on `/login` with the resulting test credentials.
5. In **Couples → Create test couple**, enter the emails of two confirmed, unpaired accounts created through the test account tool. Both accounts can then enter the new home through `/home`.

## Manage resolved submissions and test accounts

1. Run the [recycle bin and test account deletion migration](supabase/migrations/20261214030000_admin_recycle_bin.sql) after the admin dashboard migration.
2. In **Support inbox**, set a submission to **Resolved** or choose **Delete submission** to move it to **Recycle bin** in the dashboard sidebar. Use **Restore to inbox** to bring it back. Restoring a resolved submission reopens it as **In review**. The sidebar's **Audit** page shows the submission reference, action, staff email, and time for each change.
3. In **Accounts**, expand a test account and choose **Delete test account**. This permanently removes its login, profile, sent messages, invitations it created, and home membership. It uses the same server credentials as test account creation.
4. Run the [permanent support deletion migration](supabase/migrations/20261214040000_support_permanent_delete.sql) after the recycle bin migration. In the sidebar's **Recycle bin**, choose **Permanently delete** and confirm. The submission and screenshot are removed, and **Audit** keeps the history and records the permanent deletion. This uses the same server-side Supabase key as feedback. If deletion is interrupted, use **Retry permanent delete** to complete it.
5. Run the [test-account audit migration](supabase/migrations/20261214050000_test_account_audit.sql) after the permanent support deletion migration. **Audit** includes previously recorded test-account creations and new dashboard deletions. Each deletion keeps the test account name, reference, staff member, and timestamp after the account is removed.

## Supabase setup for shared room lights

1. Open the Supabase project the app already uses and go to **SQL Editor → New query**.
2. If the Supabase project is new, install the [base schema](supabase/schema.sql).
3. Paste the entire room lights migration into a new query and click **Run**. It creates `public.room_lights`, gives house members access through the app, and enables Realtime for the table. [Room lights migration](supabase/migrations/20261128000000_shared_room_lights.sql)
4. Run or deploy the `feature/lights-on-off` code with the project's existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then reload the home on both devices.
5. Flip a room's light on one device. Check that the same room changes on the other device, then reload and confirm that the setting was saved.

Rooms start with their lights on until someone saves a shared setting. Both devices use the saved on/off state for each room while displaying the time of day from their own clocks.

## App releases

[CHANGELOG.md](CHANGELOG.md) supplies both the public release notes at `/release-notes` and the notes published to GitHub. Add user-facing changes to **Unreleased** as they land. That section is excluded from the public page. Version sections support an optional summary paragraph, headings with bullet lists, and a date in the form `## [1.1.0] - YYYY-MM-DD`.

1. Prepare a release PR. Run `npm version patch --no-git-tag-version` for a fix, use `minor` for compatible features, or use `major` for breaking changes. Move the notes into a section named after the new version and commit both package files with the changelog.
2. Run `npm run release:check`. GitHub checks the version, changelog, lint, and build metadata on pull requests and on `main`.
3. Once the release is on `main` and the matching Vercel production deployment is ready, open **Actions → App release → Run workflow**, select `main`, and enter the version from `package.json`, such as `1.1.0`. The workflow creates the matching Git tag on the checked commit and publishes that section of the changelog to GitHub Releases. Rerunning it on the same commit and version is safe.

The sidebar and page footers show the release version and a short build code. `/version.json` returns the release version and a random build marker. The service worker checks for and activates new builds automatically. Public pages can reload on activation. Authentication and game screens keep the current page open, and the version marker offers **Update** when a refreshed page is available.

## Password recovery

Recovery uses the same `/auth/callback` redirect as web sign-in and email confirmation. In **Supabase → Authentication → URL Configuration**, allow that callback on each trusted deployment origin. Use the recovery email template’s `{{ .ConfirmationURL }}` link. Supabase verifies the email token, and the callback opens the password reset form with a temporary session.

Supabase Auth enforces the recovery limits server-side, including direct requests to `/auth/v1/recover`. Its default per-user interval is 60 seconds. Check the deployed project under **Authentication → Rate Limits** for its configured limits. The reset form also pauses retries for 60 seconds in the current browser and uses the same confirmation for accepted and throttled requests. [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

The password login form pauses for 60 seconds in the current browser after five incorrect attempts within five minutes, or when Supabase throttles a password sign-in. A successful password login clears the recent failure count. Supabase Auth enforces its configured `/auth/v1/token` rate limit server-side. [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

## Call relay on Vercel

Supabase Realtime exchanges call offers, answers, and ICE candidates. WebRTC can connect directly on a LAN. Calls between different networks may need a TURN server that both devices can reach. The Vercel function verifies the signed-in session through your current Supabase project and supplies TURN credentials to the browsers.

### Metered Open Relay

1. In [Metered](https://dashboard.metered.ca/), open **TURN Server → Credentials** and create or select a TURN credential. Check the billing and usage limits on your account.
2. Copy its **Username**, **Password**, and the `turn:` and `turns:` URLs shown in the **RTCConfiguration snippet**. Include the TCP/TLS 443 URL when Metered lists one.
3. In **Vercel → Project → Settings → Environment Variables**, set these server-only values for the environment you plan to deploy.

   | Variable | Value |
   | --- | --- |
   | `CALL_TURN_METERED_URLS` | The comma-separated TURN URLs copied from the snippet |
   | `CALL_TURN_METERED_USERNAME` | The Username of the TURN credential |
   | `CALL_TURN_METERED_PASSWORD` | The Password of the same TURN credential |

4. Deploy this branch to the configured environment. The Vercel function sends the TURN credentials only after verifying the user's Supabase session. New Metered credentials can take up to two minutes to propagate.

For a Metered credential with a credentials API URL, you can instead set `CALL_TURN_METERED_DOMAIN` to the app hostname and `CALL_TURN_METERED_API_KEY` to the `apiKey` in that URL. The three username/password variables take precedence over API mode. Selecting Metered keeps the other TURN providers disabled, including if a Metered setting is incomplete.

### Self-host coturn

[coturn](https://github.com/coturn/coturn) is free software and works with an existing Linux machine that can accept connections from the internet. Keep the machine awake while you use the relay. A home connection behind carrier-grade NAT needs a reachable host elsewhere. Vercel serves the credential endpoint. The coturn machine relays the call traffic.

1. Install coturn on the host. On Debian or Ubuntu, run `sudo apt install coturn`. Generate a shared secret with `openssl rand -hex 32`.
2. Edit `/etc/turnserver.conf` and set the following values. Replace `REPLACE_WITH_GENERATED_SECRET` with the generated value.

   ```ini
   listening-port=3478
   min-port=49160
   max-port=49220
   realm=our-tiny-home
   use-auth-secret
   static-auth-secret=REPLACE_WITH_GENERATED_SECRET
   no-cli
   no-multicast-peers
   denied-peer-ip=10.0.0.0-10.255.255.255
   denied-peer-ip=172.16.0.0-172.31.255.255
   denied-peer-ip=192.168.0.0-192.168.255.255
   denied-peer-ip=169.254.0.0-169.254.255.255
   ```

3. Allow TCP and UDP port `3478` and UDP ports `49160–49220` in the host firewall. If the host is behind your router, forward the same ports to it and set `listening-ip=LAN_IP`, `relay-ip=LAN_IP`, and `external-ip=PUBLIC_IP/LAN_IP` in coturn. Run `sudo systemctl enable coturn` and `sudo systemctl restart coturn`.
4. In **Vercel → Project → Settings → Environment Variables**, add both server-only variables for **Production** or for the **Preview** deployment you plan to test.

   | Variable | Example |
   | --- | --- |
   | `CALL_TURN_URLS` | `turn:YOUR_PUBLIC_HOST:3478?transport=udp,turn:YOUR_PUBLIC_HOST:3478?transport=tcp` |
   | `CALL_TURN_SHARED_SECRET` | The exact value of `static-auth-secret` |

   For restrictive networks, coturn can also serve TURN over TLS on TCP `443`. Configure `tls-listening-port=443`, set `cert` and `pkey` to a trusted certificate and private key for the public hostname, and allow the TCP port. Include `turns:YOUR_PUBLIC_HOST:443?transport=tcp` in `CALL_TURN_URLS`.
5. Deploy the updated app. The endpoint issues one-hour coturn credentials to signed-in users. Setting either self-hosted variable selects coturn, so an incomplete coturn configuration returns `relay_not_configured` until both values are valid.

### Managed Cloudflare TURN

For deployments that use [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/), set `CALL_TURN_KEY_ID` and `CALL_TURN_KEY_API_TOKEN` for the deployment environment and leave the Metered and self-hosted settings empty. The function requests one-hour credentials from Cloudflare.

### Verify the deployment

Open `/api/call-ice-servers` directly on the deployed app. A JSON `401` confirms the function recognizes the relay settings and requires a signed-in request. A JSON `503` with `relay_not_configured` means the settings are incomplete. A `404` or the app page means the function is missing. Then load the same deployed build on both devices and test an automatic call from two networks.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
