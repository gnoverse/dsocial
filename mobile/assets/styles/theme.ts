import { TextStyle } from "react-native";
import { colors } from "./colors";

// The redesign's tokens (spec docs/superpowers/specs/2026-11-30-redesign-ui-design.md §4).
// Brand values come from colors.ts; only the new ones are literals here.

const themeColors = {
  action: colors.primary,
  actionTint: "#E6F0FF",
  gnod: colors.secondary,
  gnodText: "#D4004D",
  gnodTint: "#FFE5EE",
  brand: colors.tertiary,
  text: "#0B1526",
  textSecondary: colors.text.secondary,
  textMuted: colors.text.tertiary,
  line: "#E3E8EC",
  rowLine: "#EEF1F3",
  screenAlt: "#F3F5F7",
  fill: "#F1F4F6",
  destructive: colors.red[700],
  // A report waiting for a moderator.
  pending: "#7A4100",
  pendingTint: "#FFF0DC",
  online: "#00c264",
  white: colors.white,
  onBrandMuted: colors.grey,
  onBrandAccent: "#4d9aff",
};

const fonts = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
};

const type = {
  welcome: { fontFamily: fonts.extrabold, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  name: { fontFamily: fonts.extrabold, fontSize: 22, letterSpacing: -0.3 },
  headerTitle: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 19, lineHeight: 28 },
  meta: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.4 },
  button: { fontFamily: fonts.semibold, fontSize: 15 },
} satisfies Record<string, TextStyle>;

export const theme = {
  colors: themeColors,
  fonts,
  type,
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
  radius: { chip: 12, quote: 14, card: 18, pill: 999 },
  headerRowHeight: 44,
};

export type Theme = typeof theme;
