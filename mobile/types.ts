import { KeyInfo } from "@gnolang/gnonative";

type PostInterface = {
  user: User;
  post: string;
  date: string;
  id: string;
  // The owner of the posts and the top-level thread ID, to use for GetThreadPosts, PostReply,
  // AddReaction, etc. For a reply, these are not the creator and id. See isReply.
  user_posts_addr: string;
  thread_id: number;
  n_replies: number;
  n_gnods: number;
  n_replies_all: number;
  parent_id: number;
  // The bech32 of the post's author, from the JSON's creator. "" for a hidden stub.
  creator: string;
  // A post hidden by moderation: only the ids are real.
  hidden?: boolean;
}
export type ParentPost = PostInterface

export type Post = {
  repost_parent?: ParentPost;
} & PostInterface;

export interface User extends Pick<KeyInfo, "address" | "name"> {
  bech32: string;
  avatar?: string;
}

export interface Following {
  address: string;
  started_following_at: string;
  user?: User;
}

export interface GetJsonFollowersResult {
  followers: Following[];
  n_followers: number;
}
export interface GetJsonFollowingResult {
  following: Following[];
  n_following: number;
}

export type GnoConfig = {
  Remote: string;
  ChainID: string;
  KeyName: string;
  Password: string;
  GasFee: string;
  GasWanted: bigint;
  Mnemonic: string;
};

export type NetworkMetainfo = {
  chainId: string;
  chainName: string;
  gnoAddress: string;
};

export type GnoAccount = KeyInfo;
