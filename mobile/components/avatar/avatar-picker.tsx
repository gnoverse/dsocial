import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { selectAccount, useAppSelector } from "@gno/redux";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { theme } from "@gno/styles/theme";

interface Props {
  onChanged: (imagePath: string, mimeType?: string) => void;
  size?: number;
}

// The signed-in user's avatar with a camera badge; tapping it picks a new image.
const AvatarPicker: React.FC<Props> = ({ onChanged, size = 68 }) => {
  const account = useAppSelector(selectAccount);

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5, // compress image for smaller size
    });

    if (!result.canceled) {
      const imagePath = result.assets[0].uri;
      const mimeType = result.assets[0].mimeType;

      onChanged(imagePath, mimeType);
    }
  };

  return (
    <Pressable onPress={pickImage} accessibilityRole="button" accessibilityLabel="Change avatar" style={{ width: size, height: size }}>
      <UserAvatar name={account?.name} uri={account?.avatar} size={size} />
      <View style={styles.badge}>
        <Ionicons name="camera" size={13} color={theme.colors.white} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: theme.colors.white,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default AvatarPicker;
