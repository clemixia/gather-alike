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

## Test nearby calls with VDO.Ninja

1. Apply the [VDO.Ninja call rooms migration](supabase/migrations/20261204000100_vdo_call_rooms.sql) to the Supabase project used by the test deployment. Supabase gives each paired home a random room code and password.
2. Open the same preview build on two devices and sign in as the two members of one home. Walk near each other in the same room.
3. Both call panels automatically join the same VDO.Ninja room using the players’ avatar nicknames. Allow microphone and camera access when your browser asks. Both devices start muted. Use the mic and camera buttons next to **End call** to turn them on or off. [VDO.Ninja auto-start](https://docs.vdo.ninja/advanced-settings/setup-parameters/and-autostart)
4. Check audio and video on both devices, try screen sharing in a supported browser, and switch between Default, Theater, and Fullscreen. Choose **End call** or step away to leave.

The test branch uses the public `vdo.ninja` service with the app’s existing Supabase settings. VDO.Ninja controls device permissions, media connections, and any relay traffic it uses. Keep the room link between the two people in the home.

**Default** places a shared screen above the cameras. **Theater** puts the screen beside the cameras. **Fullscreen** centers the call across the available window, with your camera above your partner’s beside a shared screen. Without a share, Fullscreen gives both cameras larger tiles side by side. In portrait layouts the feeds stack to fit the screen. The embedded **Share screen** button opens your browser’s screen picker. Switching views keeps the same room open.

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
