import { theme } from "@gno/styles/theme";
import React from "react";
import Autolink, { CustomMatcher } from "react-native-autolink";
import { HASHTAG_PATTERN, MENTION_PATTERN } from "@gno/utils/rich-text";

type Props = {
  onMentionPress?: (accountName: string) => void;
  // Called with the hashtag without the '#'.
  onHashtagPress?: (hashtag: string) => void;
  children: string;
};

const PostContentLabel: React.FC<Props> = ({ children, onMentionPress, onHashtagPress }) => {
  return (
    <Autolink
      style={{ ...theme.type.body, color: theme.colors.text }}
      linkStyle={{ color: theme.colors.action }}
      text={children}
      email={true}
      url={true}
      matchers={[
        {
          pattern: MENTION_PATTERN,
          style: { color: theme.colors.action, fontFamily: theme.fonts.medium },
          getLinkText: (replacerArgs) => `@${replacerArgs[1]}`,
          onPress: (match) => {
            console.log("Pressed mention1 ", match);

            const accountNameM1 = match.getReplacerArgs()[0];
            const accountName = accountNameM1.replace("@", "");

            onMentionPress ? onMentionPress(accountName) : null;
          },
        },
        {
          pattern: HASHTAG_PATTERN,
          style: { color: theme.colors.action, fontFamily: theme.fonts.medium },
          onPress: (match) => {
            const hashtag = match.getReplacerArgs()[1];
            onHashtagPress ? onHashtagPress(hashtag) : null;
          },
        },
      ]}
    />
  );
};

export default PostContentLabel;
