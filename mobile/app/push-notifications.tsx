import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PillButton } from "@gno/components/ui/pill-button";
import { useNotificationContext } from "@gno/provider/notification-provider";
import { theme } from "@gno/styles/theme";

// Offered once after the first sign-in, before the OS asks for the permission. See NotificationProvider.onFeedShown.
export default function PushNotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const push = useNotificationContext();
  const [turningOn, setTurningOn] = useState(false);

  const onTurnOn = async () => {
    setTurningOn(true);
    try {
      await push.turnOn();
    } finally {
      setTurningOn(false);
      router.back();
    }
  };

  const onNotNow = () => {
    push.decline();
    router.back();
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.grabber} />
      <View style={styles.body}>
        <View style={styles.icon}>
          <Ionicons name="notifications" size={40} color={theme.colors.action} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Get notified of replies
        </Text>
        <Text style={styles.text}>
          dSocial sends you a notification when someone replies to your posts or to your replies. You can turn them off at any
          time in your profile.
        </Text>
      </View>
      <View style={styles.actions}>
        <PillButton
          title="Turn on notifications"
          variant="primary"
          size="lg"
          onPress={onTurnOn}
          loading={turningOn}
          icon={<Ionicons name="notifications-outline" size={18} color={theme.colors.white} />}
        />
        <PillButton title="Not now" variant="neutral" size="lg" onPress={onNotNow} disabled={turningOn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
    paddingHorizontal: 24,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.colors.line,
    marginTop: 8,
  },
  body: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: theme.colors.actionTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: {
    ...theme.type.name,
    color: theme.colors.text,
    textAlign: "center",
  },
  text: {
    ...theme.type.body,
    fontSize: 16,
    color: theme.colors.textSecondary,
    textAlign: "center",
  },
  actions: {
    gap: 12,
  },
});
