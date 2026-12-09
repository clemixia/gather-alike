# Our Tiny Home for iPhone and iPad

The iOS app loads the deployed Our Tiny Home interface in a web view. When both apps support native voice, the regular proximity call starts a separate voice connection. iOS handles microphone capture and playback in the native app process, with the Audio background mode enabled. The web view handles the game, camera, screen sharing where available, and call controls.

## Run on a device

1. Deploy the web changes from the same branch to an HTTPS URL your devices can reach.
2. Open `OurTinyHome.xcodeproj` in Xcode on a Mac. In the OurTinyHome target's Build Settings, set `APP_WEB_URL` to that deployment URL. The default points to the production site.
3. In Signing & Capabilities, select your development team and a unique bundle identifier if needed. Select a physical iPhone or iPad as the destination and run the OurTinyHome scheme.
4. For Google sign-in, add `ourtinyhome://auth/callback` to **Supabase → Authentication → URL Configuration → Redirect URLs**. The app opens the system sign-in sheet and exchanges the authorization code with Supabase. Existing email and password login uses the same web form.

Both partners should use the updated deployment. A partner can use the native app or the website.

## Verify locked-screen audio

Start a proximity call, grant microphone permission, and confirm both participants can hear each other. Lock the iPhone or iPad for at least a minute and talk from both sides. Unlock and check that the existing call is still shown. Repeat with the microphone muted before lock, then with the partner walking out of range while the device remains locked.

The native background mode covers voice. Camera, shared-screen previews, and the game follow iOS WebKit's lifecycle. The updated website retains its web calling path for browser pairs and older clients.
