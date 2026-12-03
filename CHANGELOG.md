# Changelog

## [Unreleased]

- Stop on a chair, sofa, or bed to play the entry animation. Move again to stand up before walking away.
- Approach the edge before climbing into bed. After getting up, the lying animation replays after a short pause if you stay on the mattress.
- Bed entry follows the approach direction, and avatars turn toward the requested direction as they stand up.
- Tables cover the lower part of seated characters when the table is in front of them.
- Align furniture’s rear feet with the base of the back wall in the top rooms.
- Keep door panels and both characters visible over overlapping furniture.
- Extend both hallway walls to the top edge of the back wall.
- Support Metered as a hosted TURN relay, including credentials created with a username and password.
- Support a self-hosted coturn relay for calls across networks.
- Improve call setup on separate networks with automatic TURN discovery and clearer connection errors.
- Add a public release history with searchable notes and a “What’s new” link on the landing page.
- Show the installed build beside the release version so deployments with the same version are easy to tell apart.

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
