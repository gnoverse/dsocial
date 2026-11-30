import { useFeed } from "@gno/hooks/use-feed";

// The number of posts an account wrote (its threads), shown as "posts" on the account and profile screens.
// It is also the total that FeedView's "userPosts" pages through.
export const usePostsCount = () => {
  const feed = useFeed();

  async function fetchPostsCount(bech32: string): Promise<number> {
    // Set startIndex and endIndex to 0 to just get the n_posts.
    const r = await feed.fetchThreadPosts(bech32, 0, 0);
    return r.n_posts;
  }

  return { fetchPostsCount };
};
