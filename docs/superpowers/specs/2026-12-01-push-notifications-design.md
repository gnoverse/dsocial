# Push notifications: opt-in screen, automatic registration, open on tap, unregister on log out — design

Decided with the user on 2026-12-01.

## 1. Why

Push notifications most likely don't work today. Reading the code:

1. The app asks for the OS permission as soon as it starts, with no explanation. On a simulator this shows the alert
   "Must use physical device for push notifications" at every launch.
2. The device is registered with the notification service only if the user taps "Register" in Profile, so almost
   nobody is registered.
3. Tapping a notification does nothing (the response listener only logs).
4. Logging out leaves the device registered: the previous account's notifications keep coming. The notification
   service has no way to unregister.
5. The service is Berty's (`EXPO_PUBLIC_NOTIFICATION_REMOTE`), whatever the network: on another network, registering
   is useless.

(The server side was fixed separately: the service reconnects to the indexer, and notifies the author of the replied
post, never oneself.)

## 2. Goals and non-goals

**Goals:**

1. No permission request and no alert at launch.
2. Once, after the first sign-in, a screen explains notifications and offers to turn them on. Not on a simulator, not
   for a guest, not on a network without a notification service, not if the OS permission is already decided.
3. Turning them on (from that screen or from Profile) asks for the OS permission, then registers the device for the
   signed-in account, without another step.
4. Once on, each sign-in registers the device for that account (the service ignores a token it already has).
5. Profile shows the state and the way to change it: On, Off · Turn on, Blocked · Open settings, Not available on the
   simulator.
6. Tapping a notification opens the thread it is about, also when the app was not running.
7. Logging out unregisters the device for that account.
8. A network has the URL of its notification service, like its indexer: Berty has one, the others none.

**Non-goals:**

- Other kinds of notifications (gnods, follows, mentions): the indexer only streams replies.
- Notifications for several accounts at once, or for another network than the active one.
- Editing the notification service URL in the Network screen.

## 3. Design

### 3.1 Notification service: `UnregisterDevice`

`notificationservice.proto` gets `rpc UnregisterDevice(UnregisterDeviceRequest) returns (UnregisterDeviceResponse)`,
with `address` and `token`. It removes the token from the address's tokens (`removeToken`, which exists). Unknown
address or token: no error (logging out must not fail on it).

### 3.2 Generated clients in the app

The app imports its gRPC clients from the BSR npm packages (`@buf/gnolang_dsocial-*.bufbuild_es`), which don't have
`UnregisterDevice` (publishing needs a `buf push`). Instead, generate them from the repository's protos into
`mobile/src/grpc/gen/` with `buf generate` (template `mobile/buf.gen.yaml`, plugin `bufbuild/es:v2.6.2`, the version
the packages were made with), for both the indexer and the notification service, and drop the two `@buf/*`
dependencies. A `grpc:gen` npm script regenerates them.

### 3.3 Network

`Network` gets `notification: string` ("" if none): `https://notification.gno.berty.io` for Berty, "" for the latest
testnet, local gnodev and a custom network. The `EXPO_PUBLIC_NOTIFICATION_REMOTE` variable is no longer used.
`NotificationProvider` follows the active network, like `IndexerProvider`.

### 3.4 State

A per-device preference, saved with `jsonStore` (`dsocial-push.json`):

- `choice`: `undefined` (never asked), `"on"` or `"off"`.
- `registered`: the address and token last registered, to unregister on log out (and to re-register when either
  changes).

The OS permission (`getPermissionsAsync`) and `Device.isDevice` are read when needed, not stored.

The resulting state, shown in Profile and used to decide what to do:

| State | When |
|---|---|
| `unavailable` | the network has no notification service, or guest |
| `simulator` | not a physical device |
| `blocked` | the OS permission is denied and can't be asked again (`canAskAgain` false) |
| `on` | `choice` is "on" and the permission is granted |
| `off` | otherwise |

### 3.5 Flows

- **App start:** nothing (no permission request, no token request).
- **After sign-in (not guest)**, once the feed is shown:
  - state `unavailable`, `simulator` or `blocked`: nothing;
  - `choice` undefined and the permission not decided: open the opt-in screen;
  - `choice` "on" and permission granted: get the Expo push token and register the device (silently; failures are
    logged).
- **Opt-in screen** (`app/push-notifications.tsx`, a modal): an icon, "Get notified of replies", a line saying that a
  notification is sent when someone replies to your posts or your replies, "Turn on notifications" and "Not now".
  - Turn on: request the permission; if granted, `choice` = "on", register, close; if refused, `choice` = "off",
    close.
  - Not now: `choice` = "off", close.
- **Profile row "Push notifications"** (replaces the "Register" button), hidden if `unavailable`, and showing "Not
  available on the simulator" if `simulator`:
  - `on`: "On", tap → turn off (unregister, `choice` = "off");
  - `off`: "Off · Turn on", tap → same as the opt-in screen's "Turn on";
  - `blocked`: "Blocked · Open settings", tap → `Linking.openSettings()`.
- **Log out:** if registered, call `UnregisterDevice` (best effort, a failure doesn't block logging out), then log
  out as before.
- **Tap on a notification** (`addNotificationResponseReceivedListener`, plus `getLastNotificationResponseAsync` at
  start for a cold start): its data has `UserPostAddr` and `ThreadID`. If signed in (guest included), fetch the
  thread's top post with `GetJsonTopPostsByID` and open the thread screen. If not signed in, ignore it.

## 4. Testing

- Unit tests (`npm test`) for the pure parts: the state from (device, network, guest, choice, permission), and the
  thread target from the notification data.
- Go tests for `UnregisterDevice`.
- iOS simulator: no alert at launch; no opt-in screen on a simulator; Profile shows "Not available on the
  simulator"; a tap on a notification sent with `xcrun simctl push` opens the thread.
- Not testable here: the permission dialog, the token and a real push, which need a physical device.
