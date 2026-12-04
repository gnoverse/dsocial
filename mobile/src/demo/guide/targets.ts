// Where the guide's targets are on screen, in window points (filled by the GuideTargets on screen while the guide
// runs), and what the bubble points at. In memory only. Imports nothing from React Native, for Node's test runner.
import { HASHTAG_PATTERN, type World } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";
import { OFF_SCREEN_HINT, type GuideStep } from "./steps.ts";

export type Rect = { x: number; y: number; w: number; h: number };

let rects: Record<string, Rect> = {};
const listeners = new Set<() => void>();

export const targetsStore = {
  get: (): Record<string, Rect> => rects,
  subscribe(f: () => void): () => void {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};

const same = (a: Rect | undefined, b: Rect) => !!a && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Records where `id` is; a no-op when it has not moved. */
export function placeTarget(id: string, r: Rect) {
  if (same(rects[id], r)) return;
  rects = { ...rects, [id]: r };
  listeners.forEach((f) => f());
}

/** Forgets `id`, unless another target placed it since (`r`: what this one recorded). */
export function dropTarget(id: string, r: Rect | undefined) {
  if (!r || !same(rects[id], r)) return;
  const { [id]: _, ...rest } = rects;
  rects = rest;
  listeners.forEach((f) => f());
}

/** What the bubble points at (none: centred) and says, for a step and the targets on screen. */
export function pickAnchor(step: GuideStep, onScreen: Record<string, Rect>): { id?: string; body: string } {
  if (step.targets.length === 0) return { body: step.body };
  const id = step.targets.find((t) => onScreen[t]);
  return id ? { id, body: step.targetBodies?.[id] ?? step.body } : { body: `${step.about} ${OFF_SCREEN_HINT}` };
}

/** The guide targets a post card holds: parts of the guide's seed posts, and the replies of the user's first post. */
export function guidePostTargets(
  post: { user_posts_addr: string; id: string | number },
  world: Pick<World, "seedPost" | "firstThreadId" | "me">
): { card?: string; gnod?: string; replies?: string; name?: string } {
  const is = (key: string) => {
    const ref = world.seedPost(key);
    return !!ref && ref.userPostAddr === post.user_posts_addr && String(ref.postID) === String(post.id);
  };
  if (is(GUIDE_POSTS.gnod)) return { gnod: "feed.gnod" };
  if (is(GUIDE_POSTS.hashtag)) return { card: "feed.hashtagPost" };
  // On #gnoland, where the hashtag step's Next leads: its author is who the follow step follows.
  if (is(GUIDE_POSTS.follow)) return { name: "post.kenji" };
  const first = world.firstThreadId();
  if (first !== undefined && post.user_posts_addr === world.me && String(post.id) === String(first))
    return { replies: "feed.myReplies" };
  return {};
}

/** The guide target an opened post holds: its text, when a hashtag in it can be tapped (the hashtag step). */
export const openedPostTarget = (post: { post: string }): string | undefined =>
  // search() ignores the pattern's g flag and lastIndex.
  post.post.search(HASHTAG_PATTERN) >= 0 ? "thread.hashtag" : undefined;

/** The guide target a thread's reply field is: the user's first post with maya_lin's reply in it, or another one. */
export const composerTarget = (
  post: { user_posts_addr: string; id: string | number },
  world: Pick<World, "firstThreadId" | "firstThreadReplied" | "me">
): string => (opensRepliedFirstPost(post, world) ? "thread.composer" : "thread.reply");

/** The user opened their first post once the scripted reply is in it (guide step 5). */
export const opensRepliedFirstPost = (
  post: { user_posts_addr: string; id: string | number },
  world: Pick<World, "firstThreadId" | "firstThreadReplied" | "me">
): boolean =>
  world.firstThreadReplied() && post.user_posts_addr === world.me && String(post.id) === String(world.firstThreadId());
