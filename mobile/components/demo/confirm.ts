import { Alert } from "react-native";

/** Resolves true on the confirming button. */
const confirm = (title: string, message: string, cancel: string, yes: string) =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancel, style: "cancel", onPress: () => resolve(false) },
        { text: yes, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });

export const confirmLeave = () =>
  confirm("Leave demo mode?", "Everything you did in the demo will be erased.", "Stay in the demo", "Leave the demo");

export const confirmRestart = () =>
  confirm("Restart the guide?", "Everything you did in the demo will be erased.", "Cancel", "Restart");
