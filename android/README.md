# Our Tiny Home for Android

The Android app loads the existing Our Tiny Home interface. An active proximity call can use native WebRTC for microphone capture and playback. Android keeps the voice service running through screen lock and provides an ongoing notification with an End call action. The game, camera, and screen sharing follow the WebView lifecycle.

## Install a debug build

Use Android 8 or a newer Android version with an up-to-date Android System WebView. Install Android SDK Platform 35 and Build Tools 35.0.0, then build with JDK 17 or later. Point the app at an accessible HTTPS deployment that includes this branch's web changes. By default, the app opens the production website.

```sh
cd android
./gradlew :app:assembleDebug -PappWebUrl=https://your-updated-deployment.example
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Windows users can run `gradlew.bat` in place of `./gradlew`. An updated website or native app can join the same call from the other device. For Google sign-in, allow `ourtinyhome://auth/callback` in **Supabase → Authentication → URL Configuration → Redirect URLs**.

## Verify on a phone

1. Open the app and walk within call range of your partner. Grant microphone and notification access when prompted. Confirm two-way audio.
2. Lock the Android phone for at least a minute. Speak from both devices to confirm that both people can still hear each other.
3. Unlock the phone and repeat with its mic muted. Verify the mute state stays off when locked and when unlocked.
4. Lock the phone again, then walk out of range on the other device. Verify that Android stops capturing and playing audio and removes the call notification. Test End call from the notification during another call.
