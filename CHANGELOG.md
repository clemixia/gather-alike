# Changelog

## [Unreleased]

### Added

- The superadmin Audit page includes test-account creation and deletion, with account references retained after deletion.
- Superadmins can permanently delete submissions and screenshots from the support recycle bin while retaining their audit history.
- The support inbox has a recycle bin and audit history. Resolved submissions move to the bin automatically, and superadmins can delete test accounts.
- The superadmin dashboard shows accounts, couples, support requests, and recent admin changes. Staff can edit display names, rename homes, and provision test accounts and couples.
- Send feedback from the landing footer, contact us through Help, or report a problem with an optional screenshot. Superadmins can review submissions and track their status in the support inbox.
- Superadmins can sign in with Google or a password and keep a separate player session in the same browser.
- Customize the in-game menus and controls with five home palettes saved on your device.
- Light and dark mode buttons are available on the login, signup, password recovery, and home onboarding pages.
- The home sidebar has light and dark mode buttons in both its expanded and collapsed layouts.
- Emoji reactions play cartoon sound effects in the home, including a double swish for Wave, bubble pops for Two hearts, and a trumpet wah-wah for Crying.
- A short chime plays when a call that starts in a shared room first connects.
- Request a password reset link from the login page and choose a new password from the recovery email.
- The site can show a branded preview in shared links, and the mobile header includes the landing-page section links.

### Changed

- The landing footer links to the release archive, and the chat preview uses readable colors in both modes.
- Switching between light and dark mode reveals the destination theme as the ripple crosses the page.
- The landing page uses a sage backdrop in light mode and a forest backdrop in dark mode. The framed house preview uses the same shaded grass in both modes. The theme follows your device until you pick one.
- Oak & Sky brings warm cream, moss green, and oak to the website, with ivory panels and slate-blue controls in the home.

### Fixed

- Password reset requests show a one-minute retry countdown and a neutral confirmation when Supabase throttles a request.
- Password login pauses for one minute after five incorrect attempts in five minutes or when Supabase throttles a login.
- Unknown URLs, missing files, and unpublished release versions return a page-not-found status. Search engines can read the site’s robots file and sitemap.
- Sign-up copy and autofill follow the current URL. The landing tabs and FAQ keep their named panels in the page.
- The website respects the phone’s safe areas and keeps the landing headline readable in high contrast. The house preview has more room for the yard.
- Installation caches the app shell first and loads the game on demand. Offline navigation keeps its route, and web updates activate automatically.

## [1.3.0] - 2026-12-10

Play lo-fi in your home, arrange furniture with controls beside each item, and settle into improved sitting and lying animations.

### Added

- The Ambient Music panel offers nine lo-fi tracks, starting with Morning rain. Pick a track, skip to the next one, or adjust the saved volume. Music pauses during calls and resumes afterward.

### Changed

- Rotate and Delete appear next to the furniture you select or drag. Open the furniture catalog from the sidebar to add an item.
- Both avatars sit more naturally in south-, east-, and west-facing seats. In the side views, they lean into the backrest, and the sofa armrest draws in front of the seated avatars.
- Stop within 12 game units of a reachable seat or bed to sit or lie down. A quick movement tap gets your avatar up and out of the activation range when a clear exit is available.

### Fixed

- Indoors, automatic calls connect when both players share a room. Outdoors, they connect within 72 game units. The call ends when players lose their shared room or move out of range outdoors.
- The default call panel fits the shared screen, both cameras, and the call controls. On shorter screens, the cameras sit side by side.
- Tapping the movement pad returns control to the game after using a slider.

## [1.2.2] - 2026-12-09

Install Our Tiny Home on Android, keep voice calls going with the screen locked in the native apps, and explore a yard with roaming animals.

### Added

- Both characters can run 75% faster than walking, with HD running animations in all four directions. Hold Shift while moving on desktop. On a phone or tablet, double-tap a direction and keep your finger down on the second tap.
- The Android landing page offers a signed APK when one is published. Installed copies show an update button when a newer APK is available.
- In the native Android and iOS apps, the microphone and call audio can continue during an active proximity call with the screen locked.
- Two dogs and two cats roam the yard. Outside the fence, 25 rabbits, including young rabbits, and 15 birds explore the fields.
- Drag furniture from the catalog to a chosen spot on desktop, phone, or tablet. Tap or click to place it nearby.
- The controls below the map smoothly zoom in, zoom out, or reset to the default view.

### Changed

- The illustrated minimap follows the game camera’s zoom and visible area.
- Walking, camera tracking, and the minimap now update with each rendered frame. Partner movement is interpolated between recent positions.
- The landing preview uses the in-game house layout. The characters meet once in the living room to show how a nearby call connects.
- North-facing seats align avatars with the chair back. In the gaming chair, the avatar leans against the headrest.
- The status icons beside avatar names are sharper, and each release-notes card sizes itself to its own content.

### Fixed

- Web calls recover interrupted audio when the app returns to the foreground.
- The login and sign-up layouts stay in place when switching tabs. The version label sits in the lower-right corner.
- Long presses and mouse drags no longer highlight in-game controls and labels. Chat messages and editable fields still support selection.
- Refreshing the landing page opens it at the top, even after following a section link.
- The animated room preview stays behind the landing page header while scrolling.
- Log out or switch accounts during home setup. The landing page footer shows Log in only to signed-out visitors.
- Nearby calls end for both players when either walks beyond the call distance.
- The highway and traffic stop at the edges of the greenfield.
- Maximum zoom-out keeps the terrain filling the game window across browser zoom levels.
- Outdoor lighting stays consistent across the full map, and the backdrop follows the time of day.

## [1.2.0] - 2026-12-03

Install Our Tiny Home from the landing page and settle in with sharper characters and new sitting and lying animations.

### Added

- The Download app button opens your browser’s install prompt when available and shows manual steps for iPhone, iPad, Android, and desktop.
- Stop on a chair, sofa, or bed to sit or lie down. Move again to stand up and walk away.
- Open “See what’s new” on the landing page to browse and search the release history.
- Deployments can use Metered or self-hosted coturn to relay calls between devices that can’t connect directly.

### Changed

- Both characters have sharper pixel art when standing, walking, sitting, and lying down. The status icons beside their nicknames are smaller.
- Characters climb into bed from the side they approach and face the requested direction as they get up. Stay beside the bed to lie down again after a short pause.
- The version label shows the installed build code so you can tell deployments apart. Release notes keep their layout steady when switching versions.

### Fixed

- Calls that stall during setup retry automatically, and connection errors explain when a relay is unavailable.
- Closed gaps where the hallway walls meet the back wall and let furniture sit against the back wall in both top rooms.
- Open doors stay visible over furniture, and tables cover characters standing, walking, or sitting behind them.

## [1.1.0]

Play from a tablet, share a screen with your partner, and switch the lights on or off together.

### Added

- Touch movement controls and a tablet-friendly layout.
- Partner statuses with different prompts for nearby calls.
- Default, theater, and fullscreen call views, plus screen sharing with audio when supported.
- Morning, sunset, and evening lighting, with shared switches for individual rooms.
- Kitchen, gaming, and decor furniture, including floor mats and monitor setups.
- An in-app update button and a version label in the home sidebar and page footers.

### Changed

- Redesigned the home sidebar, minimap, furniture picker, chat, and avatar editor.
- Improved yard scenery, furniture layering, character nameplates, and reaction animations.

### Fixed

- Automatic calls can connect while device permission is pending or a microphone or camera is unavailable. Established calls can reconnect after brief network drops.
- Creating a home shows the invitation code so a partner can join.
- Room light switches appear at the entrance and synchronize between players.

## [1.0.0]

- First versioned build of the shared home, with private couple accounts, a navigable house, customizable avatars, furniture, and chat.
