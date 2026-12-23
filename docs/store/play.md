# Google Play: open testing

Play Console → dSocial (`tech.berty.dsocial.android`). What Play needs before a build can go to the open testing
track, and the answers to enter. Adapted from gno.world's pages (same developer account, accepted in 2026-11). The
French console wording is in parentheses. No credentials or personal contacts here.

Text meant to be pasted sits in code blocks with one line per paragraph or bullet: the console keeps line breaks.

## Status

State on 2026-12-22: draft app, temporary name "tech.berty.dsocial.android (unreviewed)". 1.18.1 (versionCode
580011801) is on the internal testing track, sent by `eas submit` with the service account held by EAS. Setup: all
tasks done (2026-12-23), every app content declaration included; the listing is "ready to send for review". Saved changes go to
Google from the publishing overview (Vue d'ensemble de la publication), not sent yet.

| Task (Play Console) | Status |
|---|---|
| Privacy policy (Règles de confidentialité) | **done** 2026-12-22: https://berty.tech/dsocial-privacy-policy (was Berty Messenger's) |
| App access (Informations de connexion) | **done** 2026-12-22: "Yes", demo-mode entry, full access ticked |
| Ads (Annonces) | **done** (2024, checked 2026-12-22): no ads |
| Content rating (Classification du contenu) | **done** 2026-12-22: IARC terms accepted (user's OK); 12+ (ESRB Teen, PEGI parental guidance, USK 12) |
| Child safety standards (Normes liées à la sécurité des enfants) | **done** 2026-12-23: page live (berty/www.berty.tech#512), contact hello@berty.tech, both boxes ticked |
| Target audience (Cible) | **done** 2026-12-22: 18+ |
| Data safety (Sécurité des données) | **done** 2026-12-22 (below) |
| Government apps (Applis gouvernementales) | **done** (2024): No |
| Financial features (Fonctionnalités financières) | **done** 2026-12-22: none |
| Health (Santé) | **done** 2026-12-22: none |
| App category and contact details (Catégorie et coordonnées) | **done** 2026-12-22 |
| Main store listing (Fiche Play Store) | **done** 2026-12-23: texts, icon, feature graphic, 5 screenshots; AI declaration: not labelled (user's choice) |
| Open testing track (Tests ouverts) | release 1.18.1 **sent for review** 2026-12-23 with the listing and declarations (12 changes; Google says up to 7 days) |

"ready" = the answer is written down here and only needs to be entered. The open track's first release goes through
Google's review with every task above.

## What the app does with data (reference for every form)

From the [privacy policy](https://berty.tech/dsocial-privacy-policy) and the code of 1.18.1. Berty Technologies
publishes the app and runs the dSocial services (indexer, notification service), so data sent to them is
**collected**, not shared.

| Data | Sent to | When |
|---|---|---|
| Queries for feeds, threads, profiles, which can include the user's gno.land address | gno.land RPC node, dSocial indexer | while the app is open |
| gno.land address and the device's push token | dSocial notification service | when notifications are turned on or off, on sign-out |
| Text of a reply to the user, thread ids | Expo push service, then Google (service providers) | when someone replies, if notifications are on |
| Posts, replies, reposts, gnods, follows, avatar, terms acceptance, blocks, muted words, reports | the public gno.land blockchain, signed by Gnokey | when the user acts (user-initiated, public) |
| A guest's report | Berty Technologies, by email from the user's mail app | when a guest reports |

Kept only on the device: settings, notification state, the demo-mode flag, the terms version dismissed.

Not used: ads SDKs, analytics, crash reporting, advertising ID, camera, microphone, contacts, location, files.
Android permissions of the store build (`npx expo config --type introspect`, 2026-12-22): `INTERNET`, `VIBRATE`,
`SYSTEM_ALERT_WINDOW`, `READ/WRITE_EXTERNAL_STORAGE` (from expo-image-picker); `CAMERA` and `RECORD_AUDIO` removed.
The avatar comes from the system photo picker: no `READ_MEDIA_IMAGES` declaration.

## App access (Informations de connexion)

Answer: **some functionality is restricted** ("Oui"): posting and every action need a gno.land account in the
Gnokey wallet, another app. Add one entry: "Name" `Demo mode (no account)`; user name and password empty; the box
"…full access to all features…" **ticked** (true in demo mode); "Any other information" (500 max):

```
No account or password: use demo mode, which unlocks every feature with no setup. On first launch tap "Try the demo" (later: profile button at the top left, then Demo mode > Try demo mode). A guide walks through posting, replying, gnods, following, reporting and blocking. All is simulated on the device: nothing is sent and nothing is kept. Leave with the DEMO band. Outside demo, "Browse as guest" shows the real feed, read only; acting needs the user's own gno.land key in Gnokey.
```

## Ads (Annonces)

Answer: **No, my app does not contain ads**. If asked about the advertising ID: not used (no `AD_ID`).

## Content rating (Classification du contenu)

IARC questionnaire, category **"Social or Communication"** (Social ou Communication). Contact email: hello@berty.tech.
Filling it accepts the IARC terms of use (a box to tick).

| Question | Answer | Why |
|---|---|---|
| Violence, fear, sexuality, crude humour, drugs, alcohol, tobacco, gambling | No | none in the app's own content |
| Digital purchases | No | no purchases; testnet tokens only |
| Users can interact or exchange content | **Yes** | public posts and replies |
| Users can block other users | **Yes** | "Block @name" |
| Users can report other users or content | **Yes** | "Report post", "Report @name" |
| Conversations or content are moderated | **Yes** | moderators act on reports within 24 hours, can hide posts and ban accounts |
| Interaction limited to invited friends | No | the feed is public |
| Shares the user's precise location | No | |
| Unrestricted internet access (a web browser) | No | |

## Child safety standards (Normes liées à la sécurité des enfants)

Required of every social app. The console asks for:

- **Standards URL:** `https://berty.tech/dsocial-child-safety-standards` (berty/www.berty.tech#512, live
  2026-12-23; the privacy policy links to it).
- **Contact** able to discuss the app's CSAM prevention: **hello@berty.tech** ("use another email"; decided
  2026-12-23).
- Two attestations: the app lets users report child safety issues in the app (yes: report post or account), and the
  app complies with child safety laws and reports to regional and national authorities.

## Target audience (Cible)

Proposed: **18 and over** only, "No" to appealing to children. Public, permanent posts and user-generated content;
it also keeps the app out of the Families policy. The privacy policy says the app is not directed at children.
Decided 2026-12-22.

## Data safety (Sécurité des données)

- Does the app collect or share user data? **Yes.**
- Encrypted in transit? **Yes** (HTTPS to the RPC node and the dSocial services).
- Account creation: **"My app does not allow users to create an account"**; sign-in with accounts created outside
  the app: **Yes → Other**: `Accounts on the gno.land public blockchain, held in the Gnokey wallet app. The app never holds the key and never creates or deletes such accounts.`
- Users can request deletion? **Yes**, URL `https://berty.tech/dsocial-privacy-policy#deleting-your-data`.

| Data type (Play's names) | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|
| Personal info → User IDs | Yes: gno.land address | No | Yes (guests and demo send none) | App functionality |
| Device or other IDs | Yes: push token | No (Expo and Google deliver as service providers) | Yes (notifications) | App functionality |
| Photos and videos → Photos | Yes: avatar, published on chain | No (user-initiated publication) | Yes | App functionality |
| App activity → Other user-generated content | Yes: posts, replies, reposts, gnods, follows, blocks, muted words, reports | No (user-initiated publication) | Yes | App functionality |

Not ephemeral: everything published on chain is permanent. Not collected: location (the services see the IP address
but keep no record of requests), contacts, messages (no private messaging), audio, files, health, financial info,
web history, diagnostics.

On-chain publication through Gnokey is declared as collected by dSocial: the safe side (decided 2026-12-22).

## Government apps (Applis gouvernementales)

Answer: **No**.

## Financial features (Fonctionnalités financières)

Answer: **"My app doesn't provide any financial features"**. dSocial holds no key and moves no funds: Gnokey signs
every transaction, and the store builds use testnet tokens only.

## Health (Santé)

Answer: **none of the health features**.

## App category and contact details (Catégorie et coordonnées)

- **Type:** App. **Category:** Social.
- **Email (public):** hello@berty.tech.
- **Website:** `https://github.com/gnoverse/dsocial` for now (decided 2026-12-22).
- **Phone:** empty.

## Main store listing (Fiche Play Store)

Language: English (United States), the default. Play's blockchain policy forbids promising earnings.

**App name** (30 max):

```
dSocial
```

**Short description** (80 max):

```
A decentralized social network on gno.land: post, reply and follow, on chain.
```

**Full description** (4000 max):

```
dSocial is a decentralized social network on gno.land: short posts, replies, reposts, gnods (likes), hashtags and profiles, all stored on chain.
This version runs on the Onyx testnet (onyx-1): test tokens only, no real money.

No setup needed to look around:
- browse as a guest: read the feed, threads, hashtags and profiles;
- try the demo mode: a guided tour of the whole app, posting, replying, following, reporting and blocking included, all simulated on your phone. Nothing is sent and nothing is kept when you leave.

To post, sign in with Gnokey, the gno.land wallet: your key stays in the wallet and each action is a transaction you approve there.

Safety comes first: report a post or an account, block an account, mute words. Objectionable content and abusive accounts are not tolerated, and reports are reviewed within 24 hours.

Get notified when someone replies to you, if you turn notifications on.

Everything you post on gno.land is public and permanent.
```

### Graphics

| Asset | Spec (Play) | File |
|---|---|---|
| App icon | 512×512 PNG, 32-bit with alpha, ≤ 1 MB | `assets/play-icon-512.png` |
| Feature graphic | 1024×500 JPEG or 24-bit PNG, no alpha | `assets/feature-graphic.png` |
| Phone screenshots | 2 to 8, sides 320–3840 px, long side ≤ 2× short side | `assets/phone-1-welcome.png` … `phone-5-compose.png` (1080×1920) |

Icon and feature graphic: `python3 scripts/store-feature-graphic.py` from `mobile/` (the app's icon, colours and
Inter). Redo them when `assets/images/icon.png` or the brand colours change.

The listing's "AI-generated assets" declaration (step 2 of saving it): **do not label** (decided 2026-12-23: real
screenshots and the app's icon, no generated imagery).

Screenshots (2026-12-23, 1.18.1): welcome, feed, thread, profile, new post, all but the first in demo mode (made-up
accounts and posts). No report screen: the listing does not feature it. Upload them in their number order.

1. On the Android emulator (`Medium_Phone`, 1080×2400), install the debug build
   (`android/app/build/outputs/apk/debug/app-debug.apk`), check out the release tag, and serve its JS like a store
   build: `MY_ENVIRONMENT=production npx expo start --no-dev --minify --clear`, with `adb reverse tcp:8081 tcp:8081`.
   Clear the app's data first (`adb shell pm clear tech.berty.dsocial.android`).
2. Dev menu → turn off "Tools button" so its gear does not show.
3. Clean status bar: `adb shell settings put global sysui_demo_allowed 1`, then
   `adb shell am broadcast -a com.android.systemui.demo -e command enter` and `… -e command clock -e hhmm 0941`.
4. Welcome screen (dismiss the demo offer), then Browse as guest → profile → Demo mode → Try demo mode → Skip the
   guide: the feed, theo_dev's meetup post (thread), theo_dev's profile, and the new-post sheet with a short text.
5. Capture each with `adb exec-out screencap -p > <raw-dir>/<name>.png` (names in the script), then
   `python3 scripts/store-screenshot-frames.py <raw-dir>` from `mobile/`. It crops the status bar and the DEMO band
   and hides the debug build's version on the welcome screen.

## Open testing track (Tests ouverts)

Open testing, not closed: anyone can join from the Play listing, and the console offers it without a closed test
first (checked 2026-12-23: the track is open to set up, no lock). The track exists since 2024 (178 countries, testers set); its draft release 1.0.1 (versionCode 3) is
from 2024 and is replaced by 1.18.1.

- Promote 1.18.1 from internal testing to open testing once every task above is done, then send the changes for
  review from the publishing overview (Vue d'ensemble de la publication).
- Feedback channel: hello@berty.tech.

Version code: Play flags 580011801 as far above the previous code (13). Accepted on 2026-12-23 (user's OK): codes can
never go down, and the cap is 2,100,000,000. With EAS numbering (+1 per build, gnoverse/dsocial#191) that leaves
about 1.5 billion updates; merge #191 before the next release so `semantic-release-expo`'s jumps stop.
