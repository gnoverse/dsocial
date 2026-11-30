import { useFeed } from "@gno/hooks/use-feed";

// The number shown as "posts" on an account. Moved unchanged from the account screen: for the
// signed-in user it is the count of their home feed (from the indexer), for others their own posts.
export const usePostsCount = () => {
  const feed = useFeed();

  async function fetchPostsCount(bech32: string, isCurrentUser: boolean): Promise<number> {
    if (isCurrentUser) {
      return await feed.fetchCount(bech32);
    }
    // Set startIndex and endIndex to 0 to just get the n_posts.
    const r = await feed.fetchThreadPosts(bech32, 0, 0);
    return r.n_posts;
  }

  return { fetchPostsCount };
};
