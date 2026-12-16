# TestFlight: external testing

App Store Connect → dSocial → TestFlight. What Beta App Review needs before a build can go to an external group, and
the answers to enter. Adapted from gno.world's page (same team, accepted by Beta App Review in 2026-11). No
credentials, phone numbers or personal contacts here: they live in the team's password manager.

Bundle `tech.berty.dsocial.ios`, ASC app id `6499041564` (`mobile/eas.json`, `submit.production.ios.ascAppId`).
Builds come from the release pipeline (semantic-release on `main`, then `eas build --platform all`), then
`eas submit -p ios --profile production --id <build>`. Release builds offer the onyx-1 testnet only.

## Status

State on 2026-12-08: nothing submitted. The first external build waits for the onyx-1 release (realm and services on
onyx-1, then a new release). ASC still holds 2024's test information (old contact, empty beta description).

| Item (App Store Connect) | Status | Blocked by |
|---|---|---|
| Build on TestFlight | to do | the onyx-1 release |
| External group | exists: **dSocialApp External Testers** (6 testers from 2024, public link) | — |
| Description de l'app bêta | ready (below) | — |
| Adresse e-mail pour les commentaires | ready: contact@berty.tech | — |
| Personne à contacter | ready (password manager, same person as gno.world) | — |
| Informations de connexion | ready: unchecked + review notes below | — |
| Éléments à tester (per build) | to write with the build | the build |
| Privacy policy URL | **missing**: no dSocial page yet (gno.world's is https://berty.tech/gno-world-privacy-policy) | a dSocial privacy policy page |

"ready" = the answer is written down here and only needs to be entered.

## Informations sur les tests (test information)

### Description de l'app bêta (beta app description, 4000 max)

```
dSocial is a decentralized social network on gno.land: short posts, replies, reposts, gnods (likes), hashtags and profiles, all stored on chain. This beta runs on the Onyx testnet (onyx-1): test tokens only, no real money.

What you can do without any setup:
- browse as a guest: read the feed, threads, hashtags and profiles;
- try the demo mode (offered on first launch, or Profile → Demo mode → "Try demo mode"): a guided tour of the whole app, posting, replying, following, reporting and blocking included, all simulated on your phone. Nothing is sent and nothing is kept when you leave.

To post, you sign in with Gnokey Mobile, the gno.land wallet: your key stays in the wallet and each action is a transaction you approve there. The first action asks you to accept the terms of use.

Safety: report a post or an account and block an account from the "..." menu of a post or of a profile; mute words in Profile → Muted words. Objectionable content and abusive accounts are not tolerated: reports are reviewed within 24 hours.

Please report anything odd with a TestFlight screenshot (take a screenshot in the app, then "Share Beta Feedback").
```

### Adresse e-mail pour les commentaires (feedback email)

contact@berty.tech (shared support address, also the in-app Contact row).

### Personne à contacter (Beta App Review contact)

First name, last name, phone and email of the team member Apple can reach during review: the same person as
gno.world's. Enter them from the password manager, do not write them here.

### Informations de connexion (sign-in information)

**Leave "Connexion requise" unchecked.** dSocial has no accounts and no passwords: a user is a key held in the
Gnokey Mobile wallet. The parts that need a wallet are reachable without one through the in-app demo mode, and the
feed through guest browsing. Explain it in the review notes.

### Remarques (review notes)

Labels below are the app's exact words.

```
dSocial has no accounts and no sign-in with a password, so there is no user name and password to provide. A user is a private key held in the Gnokey Mobile wallet, and every action is a transaction on the gno.land Onyx testnet. Two ways to review the app without a wallet:

1. Demo mode (everything, simulated): on first launch, tap "Try the demo" (later: tap the profile button at the top left of the feed, then Demo mode → "Try demo mode"). A "DEMO" band stays on top and a step-by-step guide shows what to try. Posting, replying, gnods, following, reporting and blocking all work and are simulated on the device: nothing is sent to any server or blockchain, and nothing is kept on leaving (tap the DEMO band, or Profile → "Leave demo mode").
2. Browse as guest (real content, read only): on the first screen, tap "Browse as guest".

User-generated content safety (guideline 1.2):
- Terms of use: shown before the first action of every account ("Accept and sign"), and in Profile → "Terms of use". They state zero tolerance for objectionable content and abusive users.
- Report: the "..." button of any post → "Report post"; the "..." button at the top right of a profile → "Report @name". A reported post is blurred at once for the reporter, with a "Report pending" tag, until a moderator decides ("Unhide" shows it again).
- Block: the same menus → "Block @name". The blocked account's posts leave the feed at once, and it can no longer reply to the blocker.
- Filter: Profile → "Muted words" blurs the text of every post by someone else containing a muted word, in the feed and in threads, with a "Muted word" tag ("Unhide" shows it).
- Moderation: reports reach the moderators, who act within 24 hours, weekends included: hidden posts show "Hidden by moderation" to everyone, and abusive accounts are banned.
In demo mode the same report, block and mute actions are available and simulated. As a guest, "Report by email" opens a mail to the moderators.
```

## Éléments à tester (what to test, per build)

Filled on each build in TestFlight → the build → "Informations sur les tests". Keep it to what changed. For the first
onyx-1 build:

```
New in this build:
- dSocial now runs on the Onyx testnet (onyx-1).
- Terms of use, accepted before your first action.
- Report a post or an account, block an account, mute words.
- Browse as a guest, or try the demo mode without a wallet.

Please check: signing in with Gnokey Mobile on Onyx, your first post (the terms sheet, then the post), and that a blocked account's posts leave your feed.
```

## Things Beta App Review may raise

- **Guideline 2.1 (demo account).** Answered by the demo mode and guest browsing (gno.world's 1.1.0 was rejected for
  this on 2026-11-01; its demo mode answered it).
- **Guideline 1.2 (user-generated content).** Answered by the terms, report, block, mute and 24-hour moderation
  above. A report reaches the moderators through the moderator page of the realm and the indexer's report stream.
- **Privacy policy.** Missing. Not required for TestFlight unless asked; needed for the App Store release.
