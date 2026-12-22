import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router, useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import { useGno } from "@gno/provider/gno-provider";
import {
  avatarTxAndRedirectToSign,
  clearLinking,
  logedOut,
  reloadAvatar,
  reportFeedback,
  selectAccount,
  selectIsGuest,
  selectModerationSupported,
  selectMyModeration,
  setProfileAccountName,
  useAppDispatch,
  useAppSelector,
} from "@gno/redux";
import { LoadingModal } from "@gno/components/loading";
import { BalanceCard } from "@gno/components/settings";
import { useSearch } from "@gno/hooks/use-search";
import { useNotificationContext } from "@gno/provider/notification-provider";
import { PushState } from "@gno/utils/push";
import AvatarPicker from "@gno/components/avatar/avatar-picker";
import { ProgressViewModal } from "@gno/components/view/progress";
import { makeAvatarDataUri } from "@gno/utils/file-utils";
import { useUserCache } from "@gno/hooks/use-user-cache";
import { useSignIn, useSignInAlert } from "@gno/hooks/use-sign-in";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { usePostsCount } from "@gno/hooks/use-posts-count";
import { PRIVACY_POLICY_URL } from "@gno/constants/contact";
import { useActiveNetwork } from "@gno/utils/network-store";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { OfferSheet } from "@gno/components/demo/offer-sheet";
import { GuideTarget } from "@gno/components/demo/guide-target";
import { confirmLeave, confirmRestart } from "@gno/components/demo/confirm";
import { useWorldChanged } from "@gno/demo/demo-provider";
import { shortAddress } from "@gno/utils/format";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { SettingsGroup, SettingsRow } from "@gno/components/ui/settings";
import { termsGate } from "@gno/moderation/terms";
import { activeBan, banMessage, mustAcceptTerms } from "@gno/moderation/state";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { setShowDsocialPosts, useShowDsocialPosts } from "@gno/utils/dsocial-posts-store";
import * as Clipboard from "expo-clipboard";
import * as Application from "expo-application";

export default function Page() {
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [demoOffer, setDemoOffer] = useState(false);
  const [chainID, setChainID] = useState("");
  const [followersCount, setFollowersCount] = useState({ n_followers: 0, n_following: 0 });
  const [postsTotal, setPostsTotal] = useState<number | undefined>(undefined);

  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const myModeration = useAppSelector(selectMyModeration);
  const supported = useAppSelector(selectModerationSupported);
  const { gnonative } = useGno();
  const search = useSearch();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const push = useNotificationContext();

  const userCache = useUserCache();
  const postsCount = usePostsCount();
  const network = useActiveNetwork();
  const demo = useDemo((s) => s.on);
  const insets = useSafeAreaInsets();

  const avatarTx = useWalletTx(() => {
    userCache.invalidateCache();
    dispatch(reloadAvatar());
  });

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      try {
        fetchAccountData();
      } catch (error: unknown | Error) {
        console.log(error);
      }
    });
    return unsubscribe;
  }, [navigation]);

  useWorldChanged(() => fetchAccountData().catch(console.log));

  // Turning on or off may ask the OS, then call the notification service.
  const onPushAction = async (action: () => Promise<void>) => {
    setLoading(true);
    try {
      await action();
    } finally {
      setLoading(false);
    }
  };

  const fetchAccountData = async () => {
    const chainId = await gnonative.getChainID();
    setChainID(chainId);

    if (!account) {
      throw new Error("No active account");
    }
    // A guest has no account: the one which provides the feed isn't theirs.
    if (guest) return;

    try {
      const followersCount = await search.GetJsonFollowersCount(account.bech32);
      setFollowersCount(followersCount);
    } catch (error: unknown | Error) {
      console.log(error);
    }

    try {
      setPostsTotal(await postsCount.fetchPostsCount(account.bech32));
    } catch (error: unknown | Error) {
      console.log(error);
    }
  };

  const openMyAccount = async () => {
    if (!account) return;
    await dispatch(setProfileAccountName(account.name));
    router.navigate({ pathname: "account" });
  };

  const copyAddress = async () => {
    if (!account) return;
    await Clipboard.setStringAsync(account.bech32);
    dispatch(reportFeedback("success", "Address copied"));
  };

  const onPressLogout = async () => {
    dispatch(clearLinking());
    dispatch(logedOut());
  };

  const onPressSignIn = useSignIn();
  const signInAlert = useSignInAlert();

  const onAvatarChanged = async (imagePath: string) => {
    if (!account) throw new Error("No account found");
    let dataUri;
    try {
      dataUri = await makeAvatarDataUri(imagePath);
    } catch (error) {
      console.log("makeAvatarDataUri", error);
      dispatch(reportFeedback("error", error instanceof Error ? error.message : "Cannot use this image."));
      return;
    }
    await avatarTx.send(avatarTxAndRedirectToSign({ dataUri, callerAddressBech32: account.bech32 }));
  };

  const ban = myModeration ? activeBan(myModeration, new Date()) : undefined;
  const banNotice = ban
    ? [banMessage(ban), "You can still block, mute and report."]
    : myModeration?.accountHidden
      ? ["Your account is hidden by moderation."]
      : undefined;

  return (
    <>
      <View style={styles.screen}>
        <ScreenHeader title="Profile" left={<HeaderBackButton />} />
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          {guest ? (
            <View style={styles.card}>
              <View style={styles.identity}>
                <View style={styles.guestAvatar}>
                  <Ionicons name="person-outline" size={30} color={theme.colors.textMuted} />
                </View>
                <View style={styles.identityTexts}>
                  <Text style={styles.name}>Guest</Text>
                  <Text style={styles.guestText}>
                    You are browsing without an account. Sign in to post, reply, gnod and follow.
                  </Text>
                </View>
              </View>
              <PillButton
                title="Sign in with Gnokey Mobile"
                variant="primary"
                onPress={onPressSignIn}
                icon={<Ionicons name="key-outline" size={18} color={theme.colors.white} />}
              />
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <View style={styles.identity}>
                  <GuideTarget id="profile.avatar">
                    <AvatarPicker onChanged={onAvatarChanged} />
                  </GuideTarget>
                  <View style={styles.identityTexts}>
                    <Text style={styles.name} numberOfLines={1}>
                      {account?.name}
                    </Text>
                    {account ? (
                      <Pressable
                        onPress={copyAddress}
                        accessibilityRole="button"
                        accessibilityLabel="Copy my address"
                        style={styles.address}
                        hitSlop={8}
                      >
                        <Text style={styles.addressText}>{shortAddress(account.bech32)}</Text>
                        <Ionicons name="copy-outline" size={14} color={theme.colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
                <GuideTarget id="profile.counts">
                  <View style={styles.tiles}>
                    <Pressable onPress={openMyAccount} accessibilityRole="button" style={styles.tile}>
                      <Text style={styles.tileNumber}>{postsTotal ?? "–"}</Text>
                      <Text style={styles.tileLabel}>Posts</Text>
                    </Pressable>
                    <Pressable onPress={openMyAccount} accessibilityRole="button" style={styles.tile}>
                      <Text style={styles.tileNumber}>{followersCount.n_followers}</Text>
                      <Text style={styles.tileLabel}>Followers</Text>
                    </Pressable>
                    <Pressable onPress={openMyAccount} accessibilityRole="button" style={styles.tile}>
                      <Text style={styles.tileNumber}>{followersCount.n_following}</Text>
                      <Text style={styles.tileLabel}>Following</Text>
                    </Pressable>
                  </View>
                </GuideTarget>
              </View>

              {banNotice ? (
                <View style={styles.card}>
                  {banNotice.map((line) => (
                    <Text key={line} style={styles.banText}>
                      {line}
                    </Text>
                  ))}
                </View>
              ) : null}

              <BalanceCard activeAccount={account} />
            </>
          )}

          <SettingsGroup title="Settings">
            <SettingsRow
              icon={<Ionicons name="globe-outline" size={18} color={theme.colors.action} />}
              tint={{ background: theme.colors.actionTint, foreground: theme.colors.action }}
              title="Network"
              subtitle={demo ? "Demo · simulated" : `${network.label} · chain ${chainID}`}
              onPress={demo ? undefined : () => router.navigate("/network")}
            />
            <PushNotificationsRow
              state={push.state}
              loading={loading}
              onTurnOn={() => onPushAction(push.turnOn)}
              onTurnOff={() => onPushAction(push.turnOff)}
              onOpenSettings={push.openSettings}
            />
            {guest ? null : <DsocialPostsRow />}
            <SettingsRow
              icon={<Ionicons name="list-outline" size={18} color={theme.colors.textSecondary} />}
              title="Logs"
              onPress={() => setModalVisible(true)}
            />
            <SettingsRow
              icon={<Ionicons name="document-text-outline" size={18} color={theme.colors.textSecondary} />}
              title="Terms of use"
              onPress={() => router.navigate("/terms")}
            />
            {supported ? (
              <SettingsRow
                icon={<Ionicons name="eye-off-outline" size={18} color={theme.colors.textSecondary} />}
                title="Muted words"
                subtitle={guest ? undefined : `${myModeration?.muted.length ?? 0}`}
                onPress={() => (guest ? signInAlert("Sign in to mute words.") : router.navigate("/muted-words"))}
              />
            ) : null}
            {myModeration && mustAcceptTerms(myModeration) ? (
              <SettingsRow
                icon={<Ionicons name="create-outline" size={18} color={theme.colors.action} />}
                tint={{ background: theme.colors.actionTint, foreground: theme.colors.action }}
                title="Sign the terms of use"
                onPress={() => void termsGate.request()}
              />
            ) : null}
            <SettingsRow
              icon={<Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.textSecondary} />}
              title="Privacy policy and contact"
              onPress={() =>
                Linking.openURL(PRIVACY_POLICY_URL).catch(() =>
                  dispatch(reportFeedback("error", `Could not open ${PRIVACY_POLICY_URL}.`))
                )
              }
            />
          </SettingsGroup>

          <SettingsGroup title="Demo mode">
            {demo ? (
              <>
                <SettingsRow
                  icon={<Ionicons name="refresh" size={18} color={theme.colors.action} />}
                  tint={{ background: theme.colors.actionTint, foreground: theme.colors.action }}
                  title="Restart the guide"
                  subtitle="The demo starts over"
                  onPress={async () => {
                    if (await confirmRestart()) demoStore.restart();
                  }}
                />
                <SettingsRow
                  title="Leave demo mode"
                  destructive
                  onPress={async () => {
                    if (await confirmLeave()) demoStore.leave();
                  }}
                />
              </>
            ) : (
              <SettingsRow
                icon={<Ionicons name="flask-outline" size={18} color={theme.colors.action} />}
                tint={{ background: theme.colors.actionTint, foreground: theme.colors.action }}
                title="Try demo mode"
                subtitle="Everything simulated, nothing kept"
                onPress={() => setDemoOffer(true)}
              />
            )}
          </SettingsGroup>

          <SettingsGroup>
            {/* In demo mode, the way out is Leave demo mode. */}
            <SettingsRow title={guest ? "Leave guest mode" : "Log out"} onPress={onPressLogout} disabled={demo} />
          </SettingsGroup>

          <Text style={styles.version}>dSocial v{Application.nativeApplicationVersion}</Text>
        </ScrollView>
      </View>
      <ProgressViewModal visible={modalVisible} onRequestClose={() => setModalVisible(false)} />
      <LoadingModal visible={avatarTx.pending} />
      <OfferSheet
        visible={demoOffer}
        onClose={() => setDemoOffer(false)}
        onTry={() => {
          setDemoOffer(false);
          demoStore.enter(account ? { account, guest } : undefined);
        }}
      />
    </>
  );
}

/** The "Posts from dSocial" switch: the editorial account's posts in the home feed. */
function DsocialPostsRow() {
  const show = useShowDsocialPosts();
  return (
    <SettingsRow
      icon={<Text style={styles.dsocialLetter}>d</Text>}
      tint={{ background: theme.colors.action, foreground: theme.colors.white }}
      title="Posts from dSocial"
      subtitle={show ? "In your feed, marked From dSocial" : "Hidden from your feed"}
      trailing={
        <Switch
          value={show}
          onValueChange={setShowDsocialPosts}
          trackColor={{ true: theme.colors.online }}
          accessibilityLabel="Posts from dSocial"
        />
      }
    />
  );
}

type PushNotificationsRowProps = {
  state: PushState | undefined;
  loading: boolean;
  onTurnOn: () => void;
  onTurnOff: () => void;
  onOpenSettings: () => void;
};

// Hidden when the network has no notification service, or for a guest.
function PushNotificationsRow({ state, loading, onTurnOn, onTurnOff, onOpenSettings }: PushNotificationsRowProps) {
  if (state === undefined || state === "unavailable") return null;

  const rowProps = {
    icon: <Ionicons name="notifications-outline" size={18} color={theme.colors.gnodText} />,
    tint: { background: theme.colors.gnodTint, foreground: theme.colors.gnodText },
    title: "Push notifications",
  };

  switch (state) {
    case "simulator":
      return <SettingsRow {...rowProps} subtitle="Not available on the simulator" />;
    case "blocked":
      return (
        <SettingsRow
          {...rowProps}
          subtitle="Blocked in the system settings"
          trailing={<PillButton title="Settings" variant="neutral" size="sm" onPress={onOpenSettings} />}
        />
      );
    case "on":
      return (
        <SettingsRow
          {...rowProps}
          subtitle="On: replies to your posts"
          trailing={<PillButton title="Turn off" variant="neutral" size="sm" onPress={onTurnOff} loading={loading} />}
        />
      );
    case "off":
      return (
        <SettingsRow
          {...rowProps}
          subtitle="Off"
          trailing={<PillButton title="Turn on" variant="primary" size="sm" onPress={onTurnOn} loading={loading} />}
        />
      );
  }
}

const styles = StyleSheet.create({
  dsocialLetter: { fontFamily: theme.fonts.extrabold, fontSize: 16, color: theme.colors.white },
  screen: {
    flex: 1,
    backgroundColor: theme.colors.screenAlt,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.card,
    padding: 16,
    gap: 14,
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  identityTexts: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 20,
    color: theme.colors.text,
  },
  address: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  addressText: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
  guestAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: theme.colors.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  banText: {
    ...theme.type.meta,
    color: theme.colors.text,
  },
  guestText: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
  tiles: {
    flexDirection: "row",
    gap: 8,
  },
  tile: {
    flex: 1,
    backgroundColor: theme.colors.screenAlt,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  tileNumber: {
    fontFamily: theme.fonts.bold,
    fontSize: 18,
    color: theme.colors.text,
  },
  tileLabel: {
    fontFamily: theme.fonts.regular,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  version: {
    ...theme.type.meta,
    fontSize: 12,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
});
