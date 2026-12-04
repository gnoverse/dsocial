import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSearch } from "@gno/hooks/use-search";
import SearchResults from "@gno/components/list/search/search-result-list";
import { HeaderBackButton } from "@gno/components/ui/screen-header";
import { GuideTarget } from "@gno/components/demo/guide-target";
import { selectAccount, selectIsGuest, useAppDispatch, useAppSelector, setProfileAccountName } from "@gno/redux";
import { hashtagFromQuery, peopleQueryFrom } from "@gno/utils/search-query";
import { theme } from "@gno/styles/theme";

export default function Search() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const search = useSearch();
  const account = useAppSelector(selectAccount);
  // A guest has no account: don't hide the one which provides the feed.
  const guest = useAppSelector(selectIsGuest);
  const dispatch = useAppDispatch();

  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<string[]>([]);

  const peopleQuery = peopleQueryFrom(query);
  const hashtag = hashtagFromQuery(query);

  useEffect(() => {
    let cancelled = false;
    if (!peopleQuery) {
      setPeople([]);
      return;
    }
    (async () => {
      try {
        const result = await search.searchUser(peopleQuery, guest ? undefined : account);
        if (!cancelled) setPeople(result);
      } catch (error) {
        console.error("searchUser", error);
        if (!cancelled) setPeople([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [peopleQuery]);

  const onPressPerson = async (accountName: string) => {
    await dispatch(setProfileAccountName(accountName));
    router.navigate({ pathname: "account" });
  };

  const onPressHashtag = (tag: string) => {
    router.push({ pathname: "/hashtag/[hashtag]", params: { hashtag: tag } });
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <HeaderBackButton />
          <GuideTarget id="search.input" style={styles.field}>
            <Ionicons name="search" size={18} color={theme.colors.textMuted} />
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="People or #hashtags"
              placeholderTextColor={theme.colors.textMuted}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search people or #hashtags"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12}>
                <Ionicons name="close-circle" size={20} color={theme.colors.textMuted} />
              </Pressable>
            ) : null}
          </GuideTarget>
        </View>
      </View>
      <SearchResults
        query={query}
        people={peopleQuery ? people : []}
        highlight={peopleQuery}
        hashtag={hashtag}
        onPressPerson={onPressPerson}
        onPressHashtag={onPressHashtag}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  headerRow: {
    height: theme.headerRowHeight + 8,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: theme.space.sm,
    paddingRight: theme.space.lg,
    gap: 4,
  },
  field: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.fill,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  input: {
    flex: 1,
    fontFamily: theme.fonts.regular,
    fontSize: 16,
    color: theme.colors.text,
    paddingVertical: 0,
  },
});
