# @scholarkit/mobile

What every phone app shares. Waypoint is the first; Cursive and Binder build their phone apps on it later. The phone app is the app's own React front end in Tauri 2 on iOS and Android, so this package only holds what a phone needs and the desktop and the browser don't.

- `src/TabBar.tsx`: the bar at the foot of the screen, up to five tabs with an icon, a label and a count.
- `src/PhoneHeader.tsx`: the top of a screen: what is open (a degree, a project), which opens the picker, and the buttons and avatar on the right.
- `src/Sheet.tsx`: the phone's dialog, a sheet from the foot of the screen.
- `src/SignInScreen.tsx`: the first screen while signed out. Sign-in opens the system's secure browser sheet; the app's Rust side does the rest (`account_sign_in`, as on the desktop, returning through the app link `com.dwarsbit.<app>:/callback` with PKCE).
- `src/UpdateRequired.tsx` and `src/version.ts`: the oldest app version the server still works with (`GET /api/mobile/min-version?app=<app>`), and the screen that asks for the update.
- `src/offline-store.ts`: a project of the account on the phone: its Yjs document with a copy in IndexedDB, so it opens and changes without a connection and merges when the phone is back online.
- `src/notifications.ts`: local reminders, handed to the phone to show at a set time, also while the app is closed (the app's `notify_cancel_all` and `notify_at` commands).
- `src/phone.ts`: `isPhone`, true in the phone app only.
- `src/mobile.css`: the styles. Import it in the app's CSS. It is plain CSS on the page's own tokens, so each app shows the parts in its own tint and in dark mode, with phone sizes: 44px tap targets, 16px text in fields and the safe areas.

Like `packages/editor`, it is mirrored with each app that uses it.
