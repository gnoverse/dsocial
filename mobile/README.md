# dSocial Mobile APP

## Requirements

The dSocial mobile app uses Expo. You can review the general expo requirements:

- Expo Requiments: <https://docs.expo.dev/get-started/installation/>
- Configure buff registry: `$ npm config set @buf:registry  https://buf.build/gen/npm/v1/`

Here are specific steps to install the requirements on your platform.

### Install requirements for macOS 13 and macOS 14

(If you are on Ubuntu, see the next section to install requirements.)

Install Xcode. To install the Command Line Developer Tools, in a terminal enter:

```sh
xcode-select --install
```

After the Developer Tools are installed, we need to make sure it is updated. In
System Preferences, click Software Update and update it if needed.

To install asdf using brew, follow instructions at <https://asdf-vm.com> . In short,
first install brew following the instructions at <https://brew.sh> . Then, in
a terminal enter:

```sh
brew install asdf gnu-tar gpg
```

If your terminal is zsh, enter:

```sh
echo -e "\n. $(brew --prefix asdf)/libexec/asdf.sh" >> ${ZDOTDIR:-~}/.zshrc
```

If your terminal is bash, enter:

```sh
echo -e "\n. \"$(brew --prefix asdf)/libexec/asdf.sh\"" >> ~/.bash_profile
```

Start a new terminal to get the changes to the environment .

(optional) To install Android Studio, download and install the latest
android-studio-{version}-mac.dmg from <https://developer.android.com/studio> .
(Tested with Narwhal 2025.1.1 .)

### Install requirements for Ubuntu 20.04, 22.04 and 24.04

To install asdf, follow instructions at <https://asdf-vm.com> . In short, in
a terminal enter:

```sh
sudo apt install curl git make
git clone https://github.com/asdf-vm/asdf.git ~/.asdf
echo '. "$HOME/.asdf/asdf.sh"' >> ~/.bashrc
echo 'export ANDROID_HOME="$HOME/Android/Sdk"' >> ~/.bashrc
echo 'export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/23.1.7779620"' >> ~/.bashrc
```

Start a new terminal to get the changes to the environment .

To install Android Studio, download the latest
android-studio-{version}-linux.tar.gz from
<https://developer.android.com/studio> . (Tested with Narwhal 2025.1.1 .)
In a terminal, enter the following with the correct {version}:

```sh
sudo tar -C /usr/local -xzf android-studio-{version}-linux.tar.gz
```

To launch Android Studio, in a terminal enter:

```sh
/usr/local/android-studio/bin/studio.sh &
```

## 🚀 How to use

### Build for iOS

#### Install the tools with asdf (only need to do once)

```sh
make asdf.install_tools
```

If you get an error like "<https://github.com/CocoaPods/CLAide.git> (at master@97b765e) is not yet checked out" then reinstall cocoapods like this:

```sh
asdf uninstall cocoapods
make asdf.install_tools
```

```sh
# to build and run on ios:
make ios
```

### Build for Android

#### Install the tools with asdf (only need to do once)

(If not building for iOS, edit the file `.tool-versions` and remove the unneeded lines for `ruby` and `cocoapods`.)

```sh
make asdf.install_tools
```

#### Set up the Android NDK

- Launch Android Studio and accept the default startup options. Create a new
  default project (so that we get the main screen).
- On the Tools menu, open the SDK Manager.
- In the "SDK Tools" tab, click "Show Package Details". Expand
  "NDK (Side by side)" and check "23.1.7779620".
- Click OK to install and close the SDK Manager.

#### Push notifications (optional)

On Android, push notifications go through Firebase, which needs the `google-services.json` file at
build time. It is not in the repository: download it from the Firebase Console (project
`dsocial-fed6b`, app `tech.berty.dsocial.android`) and put it in this `mobile` folder. The build uses
it when it is there and builds without it otherwise; push notifications then fail on Android with
"Default FirebaseApp is not initialized". After adding or removing the file, regenerate the native
project with `npx expo prebuild --clean -p android` before `make android`.

```sh
# to build and run on android:
make android

# to start Metro Bundler:
make start
```

## Demo mode

The demo lets anyone, App Store and Play reviewers included, use every feature without Gnokey Mobile, a key or tokens.
It is offline and nothing is kept. See the [design](../docs/superpowers/specs/2026-12-03-demo-mode-design.md).

- **How to reach it:** on first launch, tap **Try the demo**; or, any time, **Profile › Demo mode › Try demo mode**.
  The DEMO badge at the top, or Profile › Demo mode › Leave demo mode, leaves it.
- **Notes for the store reviewers:** "No account is needed: on first launch tap *Try the demo* (or Profile › Demo mode).
  A guide shows each feature: tap *Next* and it does each step for you (*Back* returns to the previous one), or do it
  yourself; every action is simulated, including the wallet that signs it."
- **The code:** `src/demo/` (the in-memory world, the gnonative and indexer fakes, the store, the guide's steps — pure
  modules with Node tests), `components/demo/` (badge, offer, wallet sheet, notification banner, guide bubble). The
  app's realm queries are built and parsed in `src/utils/realm-queries.ts`, shared with the fake gnonative.

## Store release

Run by hand when `main` should ship: Actions › Semantic Release › Run workflow (or `gh workflow run release.yml`).
It checks the app, then semantic-release decides from the commits since the last tag whether there is a new version
(`feat:` or `fix:`). If there is, it tags `vX.Y.Z` and starts `store-release.yml` on that tag, which builds on EAS
(`eas build --platform all --auto-submit`, the version from the tag, build numbers kept by EAS) and submits: iOS to
TestFlight, Android to the Play Console's internal testing track (`submit.production` in `eas.json`). Retry a version
with `gh workflow run store-release.yml --ref vX.Y.Z`. Both stores' keys are held by EAS: the App Store Connect API
key, and the Google Play service account key (`eas credentials -p android` › production › Google Service Account).
Moving a build to external testers is done by hand in each store console.

## Manual release to Google Play Store and Apple App Store

The manual release process uses the [`eas`](https://docs.expo.dev/build/setup/#install-the-latest-eas-cli) CLI to submit the app to the stores.

### Apple App Store

1. Download the `GoogleService-Info.plist` file from the Firebase Console.
2. Run `make ios.release_production` to build the app.
3. After the build is complete, submit it to the App Store running `eas submit --platform ios`

### Google Play Store

1. Download the `google-services.json` file from the Firebase Console.
2. Run `make android.release_production` to build the app.
3. After the build is complete, submit it to the Play Store running `eas submit --platform android`
It uses the Google Play service account key held by EAS (see above).

## Opening the App using Links

You can open this app using [Linking](https://docs.expo.dev/guides/linking/).
To understand the URL format, please refer to the 'expo-linking' usage in this project.
