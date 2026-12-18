// Demo mode's world: an in-memory dSocial realm (posts, replies, reposts, gnods, follows, names, avatars) built from
// the seed, which answers the app's queries with the realm's JSON and applies the calls the simulated wallet signs.
// Nothing moves by itself: only the scripted reactions to the user's own actions (spec §6.3). Imports nothing from
// React Native, for Node's test runner.
import { DEMO_NAME, EDITORIAL_NAME, SEED_ACCOUNTS, SEED_FOLLOWS, SEED_POSTS, WELCOME_REPLY } from "./seed.ts";
import { EMBEDDED_TERMS } from "../constants/terms.ts";
import { canonicalWord, checkReport, normalizeWord, REASONS, type ReasonKey } from "../moderation/reasons.ts";
import { accountKey, contentKey } from "../moderation/filter.ts";
import type { ModerationState } from "../moderation/state.ts";
import { PROFILE_REALM, type UserAndPostID } from "../utils/realm-queries.ts";

/** How many of the followed account's latest posts a Follow brings, as the real indexer. */
const FOLLOW_BACKFILL = 5;

/** The same as HASHTAG_PATTERN in src/utils/rich-text.ts (which a test checks), itself the realm's parseHashtags. */
export const HASHTAG_PATTERN = /(?<![\p{L}\p{M}\p{Nd}_&\/#])#([\p{L}\p{M}\p{Nd}_]*\p{L}[\p{L}\p{M}\p{Nd}_]*)/gu;

/** The realm's Post.MarshalJSON. */
export type PostJson = {
  id: number;
  createdAt: string;
  creator: string;
  user_posts_addr: string;
  thread_id: number;
  n_gnods: number;
  n_replies: number;
  n_replies_all: number;
  parent_id: number;
  repost_user?: string;
  body: string;
};

export type ThreadPostsJson = { n_threads: number; posts: { index: number; post: PostJson }[] };

export type WorldCall = { packagePath: string; fnc: string; args: [string, string][] };

export type WorldEvent =
  | { kind: "changed" }
  | { kind: "firstPost"; threadId: number }
  | { kind: "replied"; from: string; body: string; thread: { address: string; threadId: number } };

export interface Scheduler {
  after(ms: number, f: () => void): void;
  cancelAll(): void;
}

/** A Scheduler on setTimeout. */
export const timeoutScheduler = (): Scheduler => {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    after: (ms, f) => {
      const t = setTimeout(() => {
        timers.delete(t);
        f();
      }, ms);
      timers.add(t);
    },
    cancelAll: () => {
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
};

/** When the scripted reactions happen after the action (spec §6.3). */
export const WELCOME_REPLY_MS = 5000;
export const REPLY_GNOD_MS = 3000;

type Post = {
  id: number;
  owner: string;
  creator: string;
  threadId: number;
  parentId: number;
  body: string;
  createdAt: Date;
  gnods: Set<string>;
  replies: Post[];
  /** For a thread: every reply in it. */
  repliesAll: Post[];
  repostUser?: string;
};

type UserPosts = {
  counter: number;
  threads: Post[];
  followers: Set<string>;
  following: Map<string, Date>;
};

export type World = ReturnType<typeof createWorld>;

export function createWorld({ now, scheduler, realm }: { now: () => Date; scheduler: Scheduler; realm: string }) {
  const names = new Map<string, string>(); // address → name
  const addresses = new Map<string, string>(); // name → address
  for (const a of SEED_ACCOUNTS) {
    names.set(a.address, a.name);
    addresses.set(a.name, a.address);
  }
  const me = addresses.get(DEMO_NAME)!;
  const editorial = addresses.get(EDITORIAL_NAME)!;
  const userPosts = new Map<string, UserPosts>();
  const hashtags = new Map<string, Post[]>();
  const avatars = new Map<string, string>();
  const listeners = new Set<(e: WorldEvent) => void>();
  const seedRefs = new Map<string, Post>();
  /**
   * Each user's home feed, by time, like the indexer's. A new post goes on top; a Follow inserts the followed account's
   * latest posts at their place, which moves the indexes below them (the feed starts over, see feed-pages.ts).
   */
  const homeLogs = new Map<string, Post[]>();
  let seeded = false;
  let disposed = false;
  let firstThread: number | undefined;
  let firstThreadReplied = false;
  let welcomeReplyId: number | undefined;
  /** Brings the scripted reply to the first thread, until it came. */
  let welcome: (() => void) | undefined;
  const followedBack = new Set<string>();
  const gnoddedThreads = new Set<string>();

  /** Moderation, per account: who accepted the terms, blocks, muted words, reports (in insertion order). */
  const acceptedTerms = new Set<string>([me]);
  const blocked = new Map<string, Set<string>>();
  const mutedWords = new Map<string, string[]>();
  const reports = new Map<string, Set<string>>();
  const setOf = (m: Map<string, Set<string>>, a: string): Set<string> => {
    let s = m.get(a);
    if (!s) m.set(a, (s = new Set()));
    return s;
  };

  const emit = (e: WorldEvent) => listeners.forEach((f) => f(e));

  const postsOf = (address: string): UserPosts => {
    let u = userPosts.get(address);
    if (!u) {
      u = { counter: 0, threads: [], followers: new Set(), following: new Map() };
      userPosts.set(address, u);
    }
    return u;
  };

  const index = (post: Post) => {
    const seen = new Set<string>();
    for (const m of post.body.matchAll(HASHTAG_PATTERN)) {
      const tag = m[1].toLowerCase();
      if (seen.has(tag)) continue;
      seen.add(tag);
      const list = hashtags.get(tag) ?? [];
      list.push(post);
      hashtags.set(tag, list);
    }
  };

  const newPost = (
    owner: string,
    creator: string,
    body: string,
    at: Date,
    threadId: number | undefined,
    parentId: number,
    repostUser?: string
  ): Post => {
    const u = postsOf(owner);
    const id = ++u.counter;
    const post: Post = {
      id,
      owner,
      creator,
      threadId: threadId ?? id,
      parentId,
      body,
      createdAt: at,
      gnods: new Set(),
      replies: [],
      repliesAll: [],
      repostUser,
    };
    index(post);
    return post;
  };

  const getThread = (owner: string, threadId: number): Post => {
    const thread = userPosts.get(owner)?.threads.find((p) => p.id === threadId);
    if (!thread) throw new Error(`thread does not exist with id ${threadId}`);
    return thread;
  };

  const getReply = (thread: Post, replyId: number): Post => {
    const reply = thread.repliesAll.find((p) => p.id === replyId);
    if (!reply) throw new Error(`reply does not exist with id ${replyId} in thread with id ${thread.id}`);
    return reply;
  };

  /** A new thread or repost reaches its author's home feed and their followers'. */
  const toHomes = (thread: Post) => {
    if (!seeded) return;
    for (const a of [thread.owner, ...postsOf(thread.owner).followers]) homeLogs.get(a)?.push(thread);
  };

  const addThread = (author: string, body: string, at: Date): Post => {
    const thread = newPost(author, author, body, at, undefined, 0);
    postsOf(author).threads.push(thread);
    toHomes(thread);
    return thread;
  };

  const addReply = (thread: Post, parent: Post, creator: string, body: string, at: Date): Post => {
    const reply = newPost(thread.owner, creator, body, at, thread.id, parent.id);
    parent.replies.push(reply);
    thread.repliesAll.push(reply);
    return reply;
  };

  const addRepost = (thread: Post, creator: string, comment: string, at: Date): Post => {
    if (thread.parentId !== 0) throw new Error("cannot repost non-thread post");
    const repost = newPost(creator, creator, comment, at, undefined, thread.id, thread.owner);
    postsOf(creator).threads.push(repost);
    toHomes(repost);
    return repost;
  };

  const gnod = (post: Post, by: string) => {
    // The realm ignores a reaction to one's own post.
    if (post.creator !== by) post.gnods.add(by);
  };

  /** a and b sorted by time, merged by time (stable: on a tie, a's first), each post once. */
  const byTimeMerge = (a: Post[], b: Post[]): Post[] => {
    const extra = b.filter((p) => !a.includes(p));
    return [...a, ...extra].sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime());
  };

  const follow = (from: string, to: string, at: Date) => {
    const f = postsOf(from);
    if (f.following.has(to)) return;
    f.following.set(to, at);
    postsOf(to).followers.add(from);
    // As the real indexer, the followed account's 5 latest posts come too, at their place in time.
    const log = homeLogs.get(from);
    if (log) homeLogs.set(from, byTimeMerge(log, postsOf(to).threads.slice(-FOLLOW_BACKFILL)));
  };

  const unfollow = (from: string, to: string) => {
    userPosts.get(from)?.following.delete(to);
    userPosts.get(to)?.followers.delete(from);
    const log = homeLogs.get(from);
    if (log)
      homeLogs.set(
        from,
        log.filter((p) => p.owner !== to)
      );
  };

  const checkedReport = (call: WorldCall): { reason: string } => {
    const reason = arg(call, "reason");
    if (!REASONS.some((r) => r.key === reason)) throw new Error("moderation: invalid reason");
    const error = checkReport(reason as ReasonKey, arg(call, "comment"));
    if (error) throw new Error(`moderation: ${error}`);
    return { reason };
  };

  // The seed, oldest first, so that ids grow with time as on a chain.
  const start = now().getTime();
  const at = (minutesAgo: number) => new Date(start - minutesAgo * 60_000);
  for (const [from, to] of SEED_FOLLOWS) follow(addresses.get(from)!, addresses.get(to)!, at(10_000));
  for (const s of [...SEED_POSTS].sort((a, b) => b.minutesAgo - a.minutesAgo)) {
    const author = addresses.get(s.author)!;
    let post: Post;
    if (s.replyTo) {
      const parent = seedRefs.get(s.replyTo)!;
      post = addReply(getThread(parent.owner, parent.threadId), parent, author, s.body, at(s.minutesAgo));
    } else if (s.repostOf) {
      post = addRepost(seedRefs.get(s.repostOf)!, author, s.body, at(s.minutesAgo));
    } else {
      post = addThread(author, s.body, at(s.minutesAgo));
    }
    for (const name of s.gnodBy ?? []) gnod(post, addresses.get(name)!);
    seedRefs.set(s.key, post);
  }
  const byTime = (a: Post, b: Post) => a.createdAt.getTime() - b.createdAt.getTime();
  for (const [address, u] of userPosts) {
    homeLogs.set(
      address,
      [...u.threads, ...[...u.following.keys()].flatMap((a) => userPosts.get(a)?.threads ?? [])].sort(byTime)
    );
  }
  seeded = true;

  const toJson = (p: Post): PostJson => ({
    id: p.id,
    createdAt: p.createdAt.toISOString(),
    creator: p.creator,
    user_posts_addr: p.owner,
    thread_id: p.threadId,
    n_gnods: p.gnods.size,
    n_replies: p.replies.length,
    n_replies_all: p.repliesAll.length,
    parent_id: p.parentId,
    ...(p.repostUser ? { repost_user: p.repostUser } : {}),
    body: p.body,
  });

  const page = (posts: Post[], startIndex: number, endIndex: number): ThreadPostsJson => {
    const out: ThreadPostsJson = { n_threads: posts.length, posts: [] };
    for (let i = startIndex; i < endIndex && i < posts.length; i++) out.posts.push({ index: i, post: toJson(posts[i]) });
    return out;
  };

  const arg = (call: WorldCall, name: string): string => {
    const found = call.args.find(([n]) => n === name);
    if (!found) throw new Error(`missing argument ${name} of ${call.fnc}`);
    return found[1];
  };

  const target = (call: WorldCall): { thread: Post; post: Post } => {
    const thread = getThread(arg(call, "userPostsAddr"), Number(arg(call, "threadid")));
    const postId = Number(arg(call, "postid"));
    return { thread, post: postId === thread.id ? thread : getReply(thread, postId) };
  };

  const apply = (call: WorldCall, signer: string): void => {
    if (disposed) throw new Error("the demo is over");
    const time = now();
    if (call.packagePath === PROFILE_REALM) {
      if (call.fnc !== "SetStringField" || arg(call, "field") !== "Avatar") throw new Error(`unknown function ${call.fnc}`);
      avatars.set(signer, arg(call, "value"));
      emit({ kind: "changed" });
      return;
    }
    if (call.packagePath !== realm) throw new Error(`unknown realm ${call.packagePath}`);

    switch (call.fnc) {
      case "PostMessage": {
        const thread = addThread(signer, arg(call, "body"), time);
        if (signer === me && firstThread === undefined) {
          firstThread = thread.id;
          emit({ kind: "firstPost", threadId: thread.id });
          welcome = () => {
            welcome = undefined;
            const from = addresses.get(WELCOME_REPLY.from)!;
            welcomeReplyId = addReply(thread, thread, from, WELCOME_REPLY.body, now()).id;
            firstThreadReplied = true;
            emit({
              kind: "replied",
              from: WELCOME_REPLY.from,
              body: WELCOME_REPLY.body,
              thread: { address: me, threadId: thread.id },
            });
            emit({ kind: "changed" });
          };
          scheduler.after(WELCOME_REPLY_MS, () => welcome?.());
        }
        break;
      }
      case "PostReply": {
        const { thread, post } = target(call);
        const reply = addReply(thread, post, signer, arg(call, "body"), time);
        const key = `${thread.owner}:${thread.id}`;
        if (signer === me && thread.owner !== me && !gnoddedThreads.has(key)) {
          gnoddedThreads.add(key);
          scheduler.after(REPLY_GNOD_MS, () => {
            gnod(reply, thread.owner);
            emit({ kind: "changed" });
          });
        }
        break;
      }
      case "RepostThread":
        addRepost(getThread(arg(call, "userPostsAddr"), Number(arg(call, "threadid"))), signer, arg(call, "comment"), time);
        break;
      case "AddReaction":
        gnod(target(call).post, signer);
        break;
      case "Follow": {
        const followed = arg(call, "followedAddr");
        if (!userPosts.has(followed)) throw new Error("posts for followedAddr do not exist");
        follow(signer, followed, time);
        if (signer === me && !followedBack.has(followed) && !blocked.get(me)?.has(followed)) {
          followedBack.add(followed);
          follow(followed, me, time);
        }
        break;
      }
      case "Unfollow":
        unfollow(signer, arg(call, "followedAddr"));
        break;
      case "AcceptTerms":
        if (arg(call, "hash") !== EMBEDDED_TERMS.hash) throw new Error("moderation: terms of use have changed");
        acceptedTerms.add(signer);
        break;
      case "Block": {
        const a = arg(call, "addr");
        if (a === signer) throw new Error("moderation: cannot block yourself");
        setOf(blocked, signer).add(a);
        unfollow(signer, a);
        unfollow(a, signer);
        break;
      }
      case "Unblock": {
        if (!blocked.get(signer)?.delete(arg(call, "addr"))) throw new Error("moderation: not blocked");
        break;
      }
      case "Mute": {
        const muted = mutedWords.get(signer) ?? [];
        const r = normalizeWord(arg(call, "word"), muted);
        if ("error" in r) throw new Error(`moderation: ${r.error}`);
        mutedWords.set(signer, [...muted, r.word]);
        break;
      }
      case "Unmute": {
        const muted = mutedWords.get(signer) ?? [];
        const w = canonicalWord(arg(call, "word"));
        if (!muted.includes(w)) throw new Error("moderation: word is not muted");
        mutedWords.set(
          signer,
          muted.filter((x) => x !== w)
        );
        break;
      }
      case "ReportPost": {
        checkedReport(call);
        const { thread, post } = target(call);
        setOf(reports, signer).add(contentKey({ user_posts_addr: thread.owner, thread_id: thread.id, id: post.id }));
        break;
      }
      case "ReportAccount": {
        checkedReport(call);
        setOf(reports, signer).add(accountKey(arg(call, "addr")));
        break;
      }
      default:
        throw new Error(`unknown function ${call.fnc}`);
    }
    emit({ kind: "changed" });
  };

  const user = (address: string) => {
    const name = names.get(address);
    return name ? { address, name, deleted: false as const } : undefined;
  };

  return {
    me,
    meName: DEMO_NAME,
    realm,

    threadPosts(address: string, threadId: number, replyId: number, startIndex: number, endIndex: number): ThreadPostsJson {
      const u = userPosts.get(address);
      if (!u) throw new Error("posts for userPostsAddr do not exist");
      if (threadId === 0) return page(u.threads, startIndex, endIndex);
      const thread = getThread(address, threadId);
      return page(replyId === 0 ? thread.replies : getReply(thread, replyId).replies, startIndex, endIndex);
    },

    hashtagPosts(tag: string, startIndex: number, endIndex: number): ThreadPostsJson {
      return page(hashtags.get(tag.toLowerCase()) ?? [], startIndex, endIndex);
    },

    topPostsById(items: UserAndPostID[]): (PostJson | Record<string, never>)[] {
      return items.map(({ userPostAddr, postID }) => {
        const thread = userPosts.get(userPostAddr)?.threads.find((p) => p.id === postID);
        return thread ? toJson(thread) : {};
      });
    },

    /**
     * As the real indexer: the editorial account's posts mix in by time unless excludeDsocialPosts (they still show if
     * the account follows it); an address without a feed, as the guest (""), gets them alone.
     */
    homePosts(
      address: string,
      startIndex: number,
      endIndex: number,
      excludeDsocialPosts = false
    ): { n: number; items: UserAndPostID[] } {
      const own = homeLogs.get(address) ?? [];
      const home = excludeDsocialPosts ? own : byTimeMerge(own, postsOf(editorial).threads);
      return { n: home.length, items: home.slice(startIndex, endIndex).map((p) => ({ userPostAddr: p.owner, postID: p.id })) };
    },

    userByAddress: user,
    userByName: (name: string) => {
      const address = addresses.get(name);
      return address ? user(address) : undefined;
    },
    usersByPrefix: (prefix: string, max: number): string[] =>
      [...addresses.keys()]
        .filter((n) => n.startsWith(prefix))
        .sort()
        .slice(0, max),

    followers(address: string, startIndex: number, endIndex: number) {
      const u = userPosts.get(address);
      if (!u) return undefined;
      const all = [...u.followers];
      return { n_followers: all.length, followers: all.slice(startIndex, endIndex).map((a) => ({ address: a })) };
    },

    following(address: string, startIndex: number, endIndex: number) {
      const u = userPosts.get(address);
      if (!u) return undefined;
      const all = [...u.following];
      return {
        n_following: all.length,
        following: all
          .slice(startIndex, endIndex)
          .map(([a, since]) => ({ address: a, started_following_at: since.toISOString() })),
      };
    },

    termsText: (): string => EMBEDDED_TERMS.text,
    termsHash: (): string => EMBEDDED_TERMS.hash,

    /** An account's state for the realm's GetModerationState (see fake-gno). Nobody is banned or hidden in the demo. */
    moderationState: (address: string): ModerationState => ({
      accepted: acceptedTerms.has(address),
      termsEnabled: true,
      banned: false,
      banPermanent: false,
      banUntil: "",
      banReason: "",
      blocks: [...(blocked.get(address) ?? [])],
      muted: [...(mutedWords.get(address) ?? [])],
      reported: [...(reports.get(address) ?? [])],
      accountHidden: false,
    }),

    avatar: (address: string): string | undefined => avatars.get(address),

    /** The id of the first thread the user posted in the demo. */
    firstThreadId: (): number | undefined => firstThread,

    /** The scripted reply to the first thread came. */
    firstThreadReplied: (): boolean => firstThreadReplied,

    /** The id of the scripted reply to the first thread, once it came. */
    welcomeReplyId: (): number | undefined => welcomeReplyId,

    /** Brings the scripted reply to the first thread now, if it is still to come. */
    hurryWelcomeReply: (): void => {
      if (!disposed) welcome?.();
    },

    /** Where a seed post is (for the guide). */
    seedPost(key: string): UserAndPostID | undefined {
      const p = seedRefs.get(key);
      return p ? { userPostAddr: p.owner, postID: p.id } : undefined;
    },

    /** Whether `by` gnodded the top-level post `ref`. */
    gnodded: (ref: UserAndPostID, by: string): boolean => getThread(ref.userPostAddr, ref.postID).gnods.has(by),
    follows: (from: string, to: string): boolean => postsOf(from).following.has(to),

    apply,

    subscribe(f: (e: WorldEvent) => void): () => void {
      if (disposed) return () => {};
      listeners.add(f);
      return () => listeners.delete(f);
    },

    dispose() {
      disposed = true;
      scheduler.cancelAll();
      listeners.clear();
    },
  };
}
