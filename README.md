# React + TypeScript + Vite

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

The sidebar and page footers show the release version alongside the installed build code. The build code changes on each deployment, even when the release version stays the same. Each deployment also publishes the full build ID in an uncached `/version.json`. GitHub Actions builds and Git-backed Vercel builds also include their commit SHA when the platform provides it. Visible pages check for a new build once a minute and when you return to the page or reconnect. Select **Update** to reload the page with the latest build.

## Test nearby calls with Google Meet

1. In the Supabase project used by the test deployment, run the [Google Meet link migration](supabase/migrations/20261203000000_google_meet_link.sql). It adds the meeting code to the existing couples table, where only the couple’s members have access.
2. Deploy `feature/auto-call-google` with the project’s existing Supabase environment variables. Google Meet handles the call media.
3. Open **Google Meet settings** from the video icon in the home’s bottom toolbar. In [Google Meet](https://meet.google.com/), choose **New meeting → Create a meeting for later**, then paste and save that link in the home. Either partner can change it if the link expires.
4. On both devices, sign in to the same home and walk near each other in the same room. The call panel should open automatically with **Join Google Meet** for both partners. Each partner chooses **Join** in Meet, and the host may need to admit their partner depending on the meeting’s access settings.

Meet handles joining, microphone and camera permissions, screen sharing, and ending the call in its own tab or app. Walking out of range closes the nearby panel in Our Tiny Home. Leave the call from Google Meet. Google discontinued the Meet Media API for accessing live streams. [Google’s notice](https://github.com/googleworkspace/meet-media-api-samples/blob/ea2301131ac41e0c51d23da8ff24f99225063304/README.md#deprecation-notice)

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
