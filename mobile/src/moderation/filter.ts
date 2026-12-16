/**
 * What a viewer sees: pure rules that hide the posts of the accounts they block, and that show covered the posts they
 * reported or with their muted words.
 */

export type Viewer = {
  /** The viewer's own address, when signed in: their own posts are not covered by their muted words. */
  me?: string;
  blocks: readonly string[];
  muted: readonly string[];
  reported: readonly string[];
};

export const EMPTY_VIEWER: Viewer = { blocks: [], muted: [], reported: [] };

export type FilterablePost = {
  creator: string;
  post: string;
  user_posts_addr: string;
  thread_id: number;
  id: string | number;
  hidden?: boolean;
  repost_parent?: FilterablePost;
};

const WORD_CHAR = "\\p{L}\\p{M}\\p{N}_";

const compiled = new WeakMap<readonly string[], RegExp[]>();

function compile(words: readonly string[]): RegExp[] {
  let res = compiled.get(words);
  if (!res) {
    res = words
      .filter((w) => w.length > 0)
      .map(
        (w) =>
          new RegExp(
            `(?<![${WORD_CHAR}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![${WORD_CHAR}])`,
            "iu",
          ),
      );
    compiled.set(words, res);
  }
  return res;
}

/** True when `text` contains one of `words` as a whole word or phrase, in any case. */
export function containsMutedWord(text: string, words: readonly string[]): boolean {
  if (words.length === 0) return false;
  return compile(words).some((re) => re.test(text));
}

export function contentKey(p: { user_posts_addr: string; thread_id: number; id: string | number }): string {
  return `content:${p.user_posts_addr}/${p.thread_id}/${p.id}`;
}

export function accountKey(bech32: string): string {
  return `account:${bech32}`;
}

/**
 * True when the viewer reported the post and moderation did not hide it. A dismissal takes the post out of the
 * viewer's reports, so it shows again.
 */
export function isReportedBy(post: FilterablePost, viewer: Viewer): boolean {
  return !post.hidden && viewer.reported.includes(contentKey(post));
}

export type CoverReason = "reported" | "muted";

/**
 * Why the post's text shows blurred for the viewer until they unhide it, or undefined: they reported it, or it has one
 * of their muted words (a repost's comment and its quoted post are covered each for its own text).
 */
export function coverReason(post: FilterablePost, viewer: Viewer): CoverReason | undefined {
  if (post.hidden) return undefined;
  if (isReportedBy(post, viewer)) return "reported";
  if (post.creator !== viewer.me && containsMutedWord(post.post, viewer.muted)) return "muted";
  return undefined;
}

/** False for a post of an account the viewer blocks, or a repost of one: it leaves every list. */
export function isVisibleTo(post: FilterablePost, viewer: Viewer): boolean {
  // A hidden stub keeps its line in the thread.
  if (post.hidden) return true;
  if (viewer.blocks.includes(post.creator)) return false;
  if (post.repost_parent && !isVisibleTo(post.repost_parent, viewer)) return false;
  return true;
}

/** The realm answers `{}` for a hidden thread and a stub with `hidden: true` for a hidden post. */
export function isHiddenPostJson(json: unknown): boolean {
  if (json === null || json === undefined || typeof json !== "object") return true;
  const o = json as Record<string, unknown>;
  return Object.keys(o).length === 0 || o.hidden === true;
}
