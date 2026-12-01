import { ParentPost, Post, User } from "@gno/types";
import { getActiveNetwork } from "@gno/utils/network-store";
import { ErrCode, errDetailOf, useGnoNativeContext } from "@gnolang/gnonative";
import { useUserCache } from "./use-user-cache";
import useGnoJsonParser from "./use-gno-json-parser";
import { useIndexerContext } from "@gno/provider/indexer-provider";
import { Alert } from "react-native";
import { isReply } from "@gno/utils/post-utils";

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
  const { gnonative } = useGnoNativeContext();
  const cache = useUserCache();
  const parser = useGnoJsonParser();
  const indexer = useIndexerContext();

  async function fetchThreadPosts(address: string, startIndex: number, endIndex: number): Promise<ThreadPosts> {
    let result;
    try {
      result = await gnonative.qEval(getActiveNetwork().realm, `GetThreadPosts("${address}",0, 0, ${startIndex}, ${endIndex})`);
    } catch (error) {
      if (isNoUserPosts(error)) return { data: [], n_posts: 0 };
      throw error;
    }
    return await enrichData(result);
  }

  // Get the posts with the hashtag (without the '#'). Set startIndex and endIndex to 0 to just get n_posts.
  async function fetchHashtagPosts(hashtag: string, startIndex: number, endIndex: number): Promise<ThreadPosts> {
    // JSON.stringify quotes the hashtag as a string literal which is also valid in Gno.
    const result = await gnonative.qEval(getActiveNetwork().realm, `GetHashtagPosts(${JSON.stringify(hashtag)}, ${startIndex}, ${endIndex})`);
    return await enrichData(result);
  }

  // Get the replies to the post. Use the post's user_posts_addr and thread_id, which for a
  // reply are not its creator and id.
  async function fetchThread(post: Post): Promise<ThreadPosts> {
    const replyId = isReply(post) ? Number(post.id) : 0;
    const result = await gnonative.qEval(getActiveNetwork().realm, `GetThreadPosts("${post.user_posts_addr}",${post.thread_id},${replyId}, 0, 100)`);
    const json = await enrichData(result);

    return json;
  }

  async function fetchFeed(address: string, startIndex: number, endIndex: number): Promise<ThreadPosts> {
    try {
      const [nHomePosts, addrAndIDs] = await indexer.getHomePosts(address, BigInt(startIndex), BigInt(endIndex));
      const result = await gnonative.qEval(getActiveNetwork().realm, `GetJsonTopPostsByID(${addrAndIDs})`);
      return await enrichData(result, nHomePosts);
    } catch (error) {
      Alert.alert("Error while fetching posts", " " + error);
      throw error;
    }
  }

  async function enrichData(result: string, nHomePosts?: number) {
    const jsonResult = parser.toJson(result);
    // If isThread then jsonResult is {n_threads: number, posts: array<{index: number, post: Post}>} from GetThreadPosts.
    const isThread = "n_threads" in jsonResult;
    const jsonPosts = isThread ? jsonResult.posts : jsonResult;
    const n_posts = isThread ? jsonResult.n_threads : nHomePosts;

    const posts: Post[] = [];

    for (const jsonPost of jsonPosts) {
      const post = isThread ? jsonPost.post : jsonPost;
      const creator = await cache.getUser(post.creator);

      let repost_parent: Post | undefined;

      if (post.repost_user && post.parent_id) {
        const parent_user = await cache.getUser(post.repost_user as string);
        const repost = await fetchParentPost(post.parent_id, post.repost_user as string);
        repost_parent = convertToPost(repost, parent_user);
      }

      posts.push(convertToPost(post, creator, repost_parent));
    }

    return {
      data: posts.reverse(),
      n_posts,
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
      repost_parent,
    }

    return post;
  }

  async function fetchParentPost(postId: number, address: string) {
    const payload = `[]UserAndPostID{{\"${address}\", ${postId}},}`
    const result = await gnonative.qEval(getActiveNetwork().realm, `GetJsonTopPostsByID(${payload})`);
    const jsonResult = parser.toJson(result);
    return jsonResult[0];
  }

  async function fetchCount(address: string) {
    // Use a range of 0,0 to just get nHomePosts.
    const [nHomePosts, _] = await indexer.getHomePosts(address, BigInt(0), BigInt(0));
    return nHomePosts;
  }

  // Get the top-level post postId of the user posts of address (e.g. a thread, to open it).
  async function fetchPost(address: string, postId: number): Promise<Post> {
    const json = await fetchParentPost(postId, address);
    if (!json) throw new Error(`No post ${postId} of ${address}`);
    return convertToPost(json, await cache.getUser(json.creator));
  }

  return { fetchFeed, fetchCount, fetchThread, fetchThreadPosts, fetchHashtagPosts, fetchPost };
};
