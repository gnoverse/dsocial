import { Text } from "react-native";
import { shortTimeAgo } from "@gno/utils/format";
import { theme } from "@gno/styles/theme";

function TimeStampLabel({ timestamp }: { timestamp: string }) {
  return <Text style={{ ...theme.type.meta, color: theme.colors.textMuted }}>· {shortTimeAgo(new Date(timestamp), new Date())}</Text>;
}

export default TimeStampLabel;
