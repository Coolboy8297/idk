# VEYΛORA Social — Firebase setup
This adds /social/ without replacing the Arcade homepage. It uses a separately named Firebase app ("VEYΛORA_SOCIAL") pointed at the existing VEYΛORA Firebase project, keeping the Arcade's Auth session separate.

## Enable services
1. Firebase Console → Authentication → Sign-in method → enable Email/Password.
2. Firebase Console → Storage → Get started.
3. Keep the existing Realtime Database and merge the rules below into its existing rules. Do NOT replace existing Arcade rules.

## Realtime Database rules
Merge this "social" child into the existing root "rules" object:
```json
{
  "social": {
    "usernames": {
      ".read": true,
      "$username": {
        ".write": "auth != null && ((!data.exists() && newData.val() === auth.uid) || (data.val() === auth.uid && newData.val() === auth.uid))"
      }
    },
    "profiles": {
      "$uid": {
        ".read": true,
        ".write": "auth != null && auth.uid === $uid",
        ".validate": "newData.hasChildren(['username','displayName'])",
        "username": { ".validate": "newData.isString() && newData.val().matches(/^[a-z0-9_]{3,20}$/)" },
        "displayName": { ".validate": "newData.isString() && newData.val().length <= 24" },
        "bio": { ".validate": "newData.isString() && newData.val().length <= 500" },
        "meet": { ".validate": "newData.isString() && newData.val().length <= 180" },
        "theme": { ".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)" },
        "backgroundUrl": { ".validate": "newData.isString() && newData.val().length <= 500" },
        "avatarUrl": { ".validate": "newData.isString() && newData.val().length <= 1000" },
        "$other": { ".validate": true }
      }
    },
    "tracks": {
      "$uid": {
        ".read": true,
        "$track": {
          ".write": "auth != null && auth.uid === $uid",
          ".validate": "newData.hasChildren(['title','url','path']) && newData.child('title').isString() && newData.child('title').val().length <= 60"
        }
      }
    },
    "posts": {
      ".read": true,
      "$post": {
        ".write": "auth != null && !data.exists() && newData.child('uid').val() === auth.uid",
        ".validate": "newData.hasChildren(['uid','username','displayName','text','createdAt']) && newData.child('text').isString() && newData.child('text').val().length > 0 && newData.child('text').val().length <= 500"
      }
    },
    "guestbooks": {
      "$profileUid": {
        ".read": true,
        "$entry": {
          ".write": "auth != null && !data.exists() && newData.child('uid').val() === auth.uid",
          ".validate": "newData.hasChildren(['uid','name','message','createdAt']) && newData.child('name').isString() && newData.child('name').val().length <= 24 && newData.child('message').isString() && newData.child('message').val().length > 0 && newData.child('message').val().length <= 300"
        }
      }
    }
  }
}
```
Preserve all existing rules for presence, chat, calls, phone messages, and account requests. Review the merged rules before publishing.

## Storage rules
Merge these matches into existing Storage rules, preserving any Arcade matches:
```
match /social/avatars/{uid}/{fileName} {
  allow read: if true;
  allow write: if request.auth != null && request.auth.uid == uid
    && request.resource.size < 3 * 1024 * 1024
    && request.resource.contentType.matches('image/(jpeg|png|webp)');
}
match /social/music/{uid}/{fileName} {
  allow read: if true;
  allow write: if request.auth != null && request.auth.uid == uid
    && request.resource.size < 10 * 1024 * 1024
    && request.resource.contentType == 'audio/mpeg';
}
```

## MVP included
Email/password accounts, unique public profile names, editable profile fields and photo, MP3 upload/playback/removal, shared community feed, public profile URLs (/social/profile.html?u=username), and public guestbooks (signing requires login). Friend requests, profile comments, moderation tools, password reset UI, and custom domain are later milestones. Upload only audio you own or have permission to distribute.
