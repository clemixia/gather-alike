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

## Test nearby calls with Tooly Huddle

1. Apply the [Tooly call rooms migration](supabase/migrations/20261203000000_tooly_call_rooms.sql) to the Supabase project wired up to the preview deployment. The app gives each pair of home members a shared, randomly generated Huddle room code.
2. Open the same preview build on two devices and sign in as the two members of one home. Walk near each other in the same room.
3. Both call panels open with the same Huddle room. Scroll inside Huddle to **Start call** if needed. Grant browser permissions to use your mic and camera, then test audio and video from both devices, change call views, and step away to leave.

Huddle uses its own call infrastructure, so this branch needs no additional Vercel environment variables for calls. Huddle room links grant access to anyone who has them. Keep them between the two people in the home.

During testing, Huddle returned STUN servers only. Both browsers could join the same room, while media could not connect in the Cloud browser. Test with devices on separate networks before deploying this provider to production.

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
