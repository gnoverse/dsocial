import { ParentPost, Post, User } from "@gno/types";
import { getActiveNetwork } from "@gno/utils/network-store";
import { ErrCode, errDetailOf } from "@gnolang/gnonative";
import { useGno } from "@gno/provider/gno-provider";
import { useUserCache } from "./use-user-cache";
import useGnoJsonParser from "./use-gno-json-parser";
import { useIndexerContext } from "@gno/provider/indexer-provider";
import { isReply } from "@gno/utils/post-utils";
import { repliesHolding, withCounts } from "@gno/utils/opened-post";
import { buildQuery } from "@gno/utils/realm-queries";
import { isHiddenPostJson } from "../moderation/filter.ts";

interface ThreadPosts {
  data: Post[];
  n_posts: number;
}

// The realm panics for a user who never posted or followed, instead of returning an empty list.
const isNoUserPosts = (error: unknown): boolean => {
  const detail = errDetailOf(error);
  return detail?.code === ErrCode.ErrChainRejected && detail.message === "posts for userPostsAddr do not exist";
};

export const useFeed = () => {
  const { gnonative } = useGno();
  const cache = useUserCache();
  const parser = useGnoJsonParser();
  const indexer = useIndexerContext();

  async function fetchThreadPosts(address: string, startIndex: number, endIndex: number): Promise<ThreadPosts> {
    let result;
    try {
      result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetThreadPosts", address, threadId: 0, replyId: 0, start: startIndex, end: endIndex }));
    } catch (error) {
      if (isNoUserPosts(error)) return { data: [], n_posts: 0 };
      throw error;
    }
    return await enrichData(result);
  }

  // Get the posts with the hashtag (without the '#'). Set startIndex and endIndex to 0 to just get n_posts.
  async function fetchHashtagPosts(hashtag: string, startIndex: number, endIndex: number): Promise<ThreadPosts> {
    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetHashtagPosts", hashtag, start: startIndex, end: endIndex }));
    return await enrichData(result);
  }

  // Get the replies to the post. Use the post's user_posts_addr and thread_id, which for a
  // reply are not its creator and id.
  async function fetchThread(post: Post): Promise<ThreadPosts> {
    const replyId = isReply(post) ? Number(post.id) : 0;
    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetThreadPosts", address: post.user_posts_addr, threadId: post.thread_id, replyId, start: 0, end: 100 }));
    return await enrichData(result, undefined, "keep");
  }

  // The home feed of address ("" for a guest: the editorial account's posts alone).
  async function fetchFeed(address: string, startIndex: number, endIndex: number, excludeDsocialPosts = false): Promise<ThreadPosts> {
    const [nHomePosts, addrAndIDs] = await indexer.getHomePosts(address, BigInt(startIndex), BigInt(endIndex), excludeDsocialPosts);
    const result = await gnonative.qEval(getActiveNetwork().realm, `GetJsonTopPostsByID(${addrAndIDs})`);
    return await enrichData(result, nHomePosts);
  }

  // stubs: "keep" turns a hidden post into a Post with hidden: true (a thread's replies show a line for it);
  // "skip" drops it (every list).
  async function enrichData(result: string, nHomePosts?: number, stubs: "keep" | "skip" = "skip") {
    const jsonResult = parser.toJson(result);
    // If isThread then jsonResult is {n_threads: number, posts: array<{index: number, post: Post}>} from GetThreadPosts.
    const isThread = "n_threads" in jsonResult;
    const jsonPosts = isThread ? jsonResult.posts : jsonResult;
    const n_posts = isThread ? jsonResult.n_threads : nHomePosts;

    const posts: Post[] = [];

    for (const jsonPost of jsonPosts) {
      const post = isThread ? jsonPost.post : jsonPost;
      if (isHiddenPostJson(post)) {
        if (stubs === "keep" && post) posts.push(hiddenStub(post));
        continue;
      }
      const creator = await cache.getUser(post.creator);

      let repost_parent: Post | undefined;

      if (post.repost_user && post.parent_id) {
        const repost = await fetchParentPost(post.parent_id, post.repost_user as string);
        if (isHiddenPostJson(repost)) {
          repost_parent = hiddenStub({ id: post.parent_id, user_posts_addr: post.repost_user, thread_id: post.parent_id, parent_id: 0 });
        } else {
          const parent_user = await cache.getUser(post.repost_user as string);
          repost_parent = convertToPost(repost, parent_user);
        }
      }

      posts.push(convertToPost(post, creator, repost_parent));
    }

    return {
      data: posts.reverse(),
      n_posts,
    };
  }

  // What stands for a post hidden by moderation: its ids, and nothing else.
  function hiddenStub(jsonPost: any): Post {
    return {
      user: { name: "", address: "" as any, bech32: "", avatar: undefined },
      id: String(jsonPost.id ?? ""),
      user_posts_addr: jsonPost.user_posts_addr ?? "",
      thread_id: jsonPost.thread_id ?? 0,
      post: "",
      date: "",
      n_replies: 0,
      n_gnods: 0,
      n_replies_all: 0,
      parent_id: jsonPost.parent_id ?? 0,
      creator: "",
      hidden: true,
    };
  }

  function convertToPost(jsonPost: any, creator: User, repost_parent?: ParentPost): Post {
    const post: Post = {
      user: {
        name: creator.name,
        address: creator.address,
        avatar: creator.avatar,
        bech32: ''
      },
      id: jsonPost.id,
      user_posts_addr: jsonPost.user_posts_addr,
      thread_id: jsonPost.thread_id,
      post: jsonPost.body,
      date: jsonPost.createdAt,
      n_replies: jsonPost.n_replies,
      n_gnods: jsonPost.n_gnods,
      n_replies_all: jsonPost.n_replies_all,
      parent_id: jsonPost.parent_id,
      creator: jsonPost.creator,
      repost_parent,
    }

    return post;
  }

  async function fetchParentPost(postId: number, address: string) {
    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetJsonTopPostsByID", items: [{ userPostAddr: address, postID: postId }] }));
    const jsonResult = parser.toJson(result);
    return jsonResult[0];
  }

  async function fetchCount(address: string, excludeDsocialPosts = false) {
    // Use a range of 0,0 to just get nHomePosts.
    const [nHomePosts, _] = await indexer.getHomePosts(address, BigInt(0), BigInt(0), excludeDsocialPosts);
    return nHomePosts;
  }

  // Get the top-level post postId of the user posts of address (e.g. a thread, to open it).
  async function fetchPost(address: string, postId: number): Promise<Post> {
    const json = await fetchParentPost(postId, address);
    if (!json) throw new Error(`No post ${postId} of ${address}`);
    if (isHiddenPostJson(json)) throw new Error("This post was hidden by moderation.");
    return convertToPost(json, await cache.getUser(json.creator));
  }

  // The post again (a thread by its id, a reply among its parent's replies), for its counts.
  async function fetchAgain(post: ParentPost): Promise<Post | undefined> {
    if (!isReply(post)) return fetchPost(post.user_posts_addr, Number(post.id));
    const { threadId, replyId } = repliesHolding(post);
    const result = await gnonative.qEval(
      getActiveNetwork().realm,
      buildQuery({ fn: "GetThreadPosts", address: post.user_posts_addr, threadId, replyId, start: 0, end: 100 })
    );
    // A stub has no counts: a post hidden since stays as it was.
    return (await enrichData(result)).data.find((p) => String(p.id) === String(post.id));
  }

  // An opened post with fresh counts, its quoted post's too for a repost. A count it can't fetch stays as it was.
  async function refreshPost(post: Post): Promise<Post> {
    const settle = (p: Promise<Post | undefined>) =>
      p.catch((error) => {
        console.error("refreshPost", error);
        return undefined;
      });
    const [fresh, freshParent] = await Promise.all([
      settle(fetchAgain(post)),
      post.repost_parent ? settle(fetchAgain(post.repost_parent)) : undefined,
    ]);
    return withCounts(post, fresh, freshParent);
  }

  return { fetchFeed, fetchCount, fetchThread, fetchThreadPosts, fetchHashtagPosts, fetchPost, refreshPost };
};
