import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { setPostToReply, setProfileAccountName, useAppDispatch } from "@gno/redux";
import { useFeed } from "@gno/hooks/use-feed";
import { demoStore } from "@gno/demo/use-demo";
import { STEPS } from "@gno/demo/guide/steps";
import { nextAction, type GuideShow } from "@gno/demo/guide/autopilot";
import { postRoute } from "@gno/utils/post-route";
import { guideScreen } from "@gno/demo/guide/screen";

/** The least time between two Nexts. */
const HOLD_MS = 500;

/**
 * The guide bubble's Next and Back. Next applies the step's action to the demo world (no wallet sheet), moves the guide
 * on, then shows where the result is; Back shows the previous step from the feed, undoing nothing. See the spec,
 * 2026-12-03-demo-guide-next-back-design.md.
 */
export function useGuideControls(): { next: () => void; back: () => void; busy: boolean } {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const feed = useFeed();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);

  const show = async (where: GuideShow) => {
    switch (where.kind) {
      case "feed":
        router.dismissTo("/home/feed");
        return;
      case "thread": {
        const post = await feed.fetchPost(where.address, where.postId);
        await dispatch(setPostToReply(post));
        router.navigate(postRoute(post));
        return;
      }
      case "reply": {
        // Above its thread, as when the user opens it there.
        const thread = await feed.fetchPost(where.address, where.threadId);
        const reply = (await feed.fetchThread(thread)).data.find((p) => Number(p.id) === where.replyId);
        if (!reply) throw new Error(`No reply ${where.replyId} in thread ${where.threadId} of ${where.address}`);
        await dispatch(setPostToReply(reply));
        const route = postRoute(reply);
        router.push({ ...route, params: { ...route.params, text: where.text } });
        return;
      }
      case "account":
        await dispatch(setProfileAccountName(where.name));
        router.navigate({ pathname: "account" });
        return;
      case "hashtag":
        router.push({ pathname: "/hashtag/[hashtag]", params: { hashtag: where.tag } });
        return;
      case "profile":
        router.navigate("/home/profile");
        return;
      case "stay":
        return;
      case "composer":
        router.navigate({ pathname: "/post", params: { text: where.text } });
        return;
    }
  };

  const next = async () => {
    // A second tap while one runs would post or reply twice; a fumbled double tap would do the next step too.
    if (running.current) return;
    const { guideStep, world } = demoStore.get();
    if (guideStep === null || !world) return;
    const step = STEPS[guideStep];
    if (step.id === "end") {
      demoStore.next();
      return;
    }
    running.current = true;
    setBusy(true);
    const started = Date.now();
    try {
      const screen = guideScreen.get();
      const { call, show: where, stay } = nextAction(step, world, screen);
      if (call) world.apply(call, world.me);
      if (call && screen?.kind === "post") screen.sent?.();
      if (stay) {
        // Next only opened the step's screen: the step is still to do there.
        await show(where);
        return;
      }
      // Before showing: a screen that moves the guide on when it opens (step 5's thread, step 7's hashtag) must find
      // the guide already on the following step.
      demoStore.next();
      await show(where);
    } catch (e) {
      // The demo left or restarted meanwhile, or the world refused the call (then the guide stayed where it was).
      console.error("demo guide Next", e);
    } finally {
      // Held a moment even when showing is instant, so that a double tap doesn't also do the following step.
      setTimeout(
        () => {
          running.current = false;
          setBusy(false);
        },
        Math.max(0, HOLD_MS - (Date.now() - started))
      );
    }
  };

  const back = () => {
    if (running.current) return;
    demoStore.back();
    router.dismissTo("/home/feed");
  };

  return { next, back, busy };
}
