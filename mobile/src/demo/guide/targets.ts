// Where the guide's targets are on screen, in window points (filled by the GuideTargets on screen while the guide
// runs), and what the bubble points at. In memory only. Imports nothing from React Native, for Node's test runner.
import type { World } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";
import { OFF_SCREEN_BODY, type GuideStep } from "./steps.ts";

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
export function pickAnchor(step: GuideStep, onScreen: Record<string, Rect>, postedOnce: boolean): { id?: string; body: string } {
  const noPost = !postedOnce && step.noPostTargets;
  const targets = noPost ? step.noPostTargets! : step.targets;
  const body = noPost ? (step.noPostBody ?? step.body) : step.body;
  if (targets.length === 0) return { body };
  const id = targets.find((t) => onScreen[t]);
  return id ? { id, body } : { body: OFF_SCREEN_BODY };
}

/** The guide targets a post card holds: parts of the guide's seed posts, and the replies of the user's first post. */
export function guidePostTargets(
  post: { user_posts_addr: string; id: string | number },
  world: Pick<World, "seedPost" | "firstThreadId" | "me">
): { card?: string; gnod?: string; replies?: string } {
  const is = (key: string) => {
    const ref = world.seedPost(key);
    return !!ref && ref.userPostAddr === post.user_posts_addr && String(ref.postID) === String(post.id);
  };
  if (is(GUIDE_POSTS.gnod)) return { gnod: "feed.gnod" };
  if (is(GUIDE_POSTS.thread)) return { card: "feed.thread" };
  if (is(GUIDE_POSTS.hashtag)) return { card: "feed.hashtagPost" };
  const first = world.firstThreadId();
  if (first !== undefined && post.user_posts_addr === world.me && String(post.id) === String(first))
    return { replies: "feed.myReplies" };
  return {};
}

/** The user opened their first post once the scripted reply is in it (guide step 5). */
export const opensRepliedFirstPost = (
  post: { user_posts_addr: string; id: string | number },
  world: Pick<World, "firstThreadId" | "firstThreadReplied" | "me">
): boolean =>
  world.firstThreadReplied() && post.user_posts_addr === world.me && String(post.id) === String(world.firstThreadId());
