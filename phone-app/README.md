# VEYΛORA Phone

This is a separate Android app for private messages sent from VEYΛORA Arcade with `/phone your message`.

## First-time pairing

1. Build and install the **VEYΛORA Phone** APK from the `Build VEYΛORA Phone APK` GitHub Actions workflow.
2. Open the app and copy the **Device ID** it displays.
3. In Firebase Console, open the VEYAORA Realtime Database **Data** tab.
4. Add a root-level string value named `phoneOwnerUid` and paste the Device ID as its value.
5. Return to the app and tap **CHECK SETUP / REFRESH**.
6. Tap **ENABLE MESSAGE NOTIFICATIONS** and allow Android notifications.

The database rules workflow deploys the new private inbox rules when `firebase-database.rules.json` changes. The app will not access the inbox until its device ID matches `phoneOwnerUid`.

## Messaging

- Friends send messages with `/phone message text` in the website community chat.
- The app reads only `phoneInbox/{phoneOwnerUid}/messages`; it does not read public community chat.
- Replies are written to `phoneReplies/{senderUid}`, which only that sender can read.
- The phone notification listener uses an Android foreground service so it can keep a realtime database connection while the app is in the background. Android shows an ongoing connection notification while this is enabled. Force-stopping the app or disabling the service stops alerts; reopen the app and enable notifications again.

## Build

GitHub Actions -> **Build VEYΛORA Phone APK** -> run workflow. Download the `VEYΛORA-Phone-Android` artifact from the completed run and extract the APK.
