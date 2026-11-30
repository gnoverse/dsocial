import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import SearchItem from "./search-item";
import SearchEmptyList from "./search-empty-list";
import { theme } from "@gno/styles/theme";

type Props = {
  query: string;
  people: string[];
  // The typed name prefix, shown in color in each name.
  highlight?: string;
  // The hashtag to offer (without '#'), if the query is one.
  hashtag?: string;
  onPressPerson: (name: string) => void;
  onPressHashtag: (hashtag: string) => void;
};

function SearchResults({ query, people, highlight, hashtag, onPressPerson, onPressHashtag }: Props) {
  if (query.trim() === "") return <SearchEmptyList message="Search people by name, or a #hashtag" />;
  if (people.length === 0 && !hashtag) return <SearchEmptyList message="No results found" />;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {people.length > 0 ? (
        <>
          <Text style={styles.section}>People</Text>
          {people.map((name) => (
            <SearchItem key={name} name={name} highlight={highlight} onPress={onPressPerson} />
          ))}
        </>
      ) : null}
      {hashtag ? (
        <>
          <Text style={styles.section}>Hashtag</Text>
          <Pressable
            onPress={() => onPressHashtag(hashtag)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.hashTile}>
              <Text style={styles.hashMark}>#</Text>
            </View>
            <View style={styles.texts}>
              <Text style={styles.title} numberOfLines={1}>
                #{hashtag}
              </Text>
              <Text style={styles.subtitle}>See posts with this hashtag</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Pressable>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  section: {
    ...theme.type.sectionLabel,
    color: theme.colors.textMuted,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  pressed: {
    backgroundColor: theme.colors.fill,
  },
  hashTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.actionTint,
    alignItems: "center",
    justifyContent: "center",
  },
  hashMark: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 20,
    color: theme.colors.action,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: theme.fonts.bold,
    fontSize: 15,
    color: theme.colors.text,
  },
  subtitle: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
});

export default SearchResults;
