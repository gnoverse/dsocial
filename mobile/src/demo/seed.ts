// Demo mode's starting content: invented accounts and posts, never taken from a real network. See the spec,
// docs/superpowers/specs/2026-12-03-demo-mode-design.md §6.1. Names follow the app's MENTION_PATTERN (a letter then at
// least 5 of [_a-z0-9]) so that mentions highlight.
import { bech32Encode } from "./bech32.ts";
import { GUEST_FEED_ADDRESS } from "../constants/guest-feed.ts";

export const DEMO_NAME = "demo_you";

const NAMES = [DEMO_NAME, "maya_lin", "theo_dev", "nadia_r", "kenji_m", "gnome_lab"];

/** dSocial's editorial account, whose posts every home feed shows, as in the real app. */
export const EDITORIAL_NAME = "dsocial";

/**
 * The user first. Valid bech32 addresses made from fixed bytes: they are nobody's on any chain. The editorial account
 * last, with its real address (GUEST_FEED_ADDRESS): the demo is offline, and the app's label and switch work unchanged.
 */
export const SEED_ACCOUNTS: { name: string; address: string }[] = [
  ...NAMES.map((name, i) => ({
    name,
    address: bech32Encode(
      "g",
      Uint8Array.from({ length: 20 }, (_, j) => (0xd0 + i * 37 + j * 11) & 0xff)
    ),
  })),
  { name: EDITORIAL_NAME, address: GUEST_FEED_ADDRESS },
];

/** [follower, followed], by name. demo_you follows 3 and is followed by 2. */
export const SEED_FOLLOWS: [follower: string, followed: string][] = [
  [DEMO_NAME, "maya_lin"],
  [DEMO_NAME, "theo_dev"],
  [DEMO_NAME, "nadia_r"],
  ["maya_lin", DEMO_NAME],
  ["maya_lin", "theo_dev"],
  ["nadia_r", DEMO_NAME],
  ["nadia_r", "gnome_lab"],
  ["theo_dev", "maya_lin"],
  ["theo_dev", "nadia_r"],
  ["kenji_m", "gnome_lab"],
  ["gnome_lab", "kenji_m"],
];

export type SeedPost = {
  key: string;
  author: string;
  minutesAgo: number;
  body: string;
  /** The key of the post replied to (a thread or a reply). */
  replyTo?: string;
  /** The key of the thread reposted; body is the comment. */
  repostOf?: string;
  gnodBy?: string[];
};

export const SEED_POSTS: SeedPost[] = [
  {
    key: "t3",
    author: "theo_dev",
    minutesAgo: 3500,
    body: "My #gnoland reading list: Effective Gno, the realm cookbook and the gnodev README.",
  },
  { key: "g2", author: "gnome_lab", minutesAgo: 3000, body: "New docs on testing realms are up." },
  { key: "k2", author: "kenji_m", minutesAgo: 2880, body: "Anyone else running gnodev on a Raspberry Pi?" },
  { key: "y1", author: DEMO_NAME, minutesAgo: 2600, body: "Trying out dSocial. Hello, gno.land!", gnodBy: ["maya_lin"] },
  {
    key: "th2",
    author: "theo_dev",
    minutesAgo: 2000,
    body: "Hot take: on-chain posts make you think twice before posting. That's a feature.",
    gnodBy: ["nadia_r", "maya_lin"],
  },
  { key: "m2", author: "maya_lin", minutesAgo: 1800, body: "Coffee + code. ☕️" },
  {
    key: "n1",
    author: "nadia_r",
    minutesAgo: 1440,
    body: "Reading realm code on a Sunday. Gno makes smart contracts feel like plain Go. #gnoland",
    gnodBy: ["maya_lin"],
  },
  { key: "n1r1", author: "theo_dev", minutesAgo: 1400, replyTo: "n1", body: "Gno on Sundays is the best kind of Gno." },
  {
    key: "g1",
    author: "gnome_lab",
    minutesAgo: 900,
    body: "Weekly tip: your realm's Render() is its homepage. Make it nice. #gnoland",
    gnodBy: ["kenji_m", "nadia_r"],
  },
  {
    key: "k1",
    author: "kenji_m",
    minutesAgo: 600,
    body: "Shipped my first realm today: a tiny guestbook. #gnoland #buildinpublic",
    gnodBy: ["gnome_lab", "maya_lin", "theo_dev"],
  },
  { key: "k1r1", author: "maya_lin", minutesAgo: 580, replyTo: "k1", body: "Congrats! Where can I sign it?" },
  {
    key: "t1",
    author: "theo_dev",
    minutesAgo: 300,
    body: "Who's coming to the meetup on Friday? @nadia_r @demo_you",
    gnodBy: ["maya_lin", "nadia_r"],
  },
  { key: "t1r1", author: "nadia_r", minutesAgo: 280, replyTo: "t1", body: "Count me in! I'll bring stickers." },
  { key: "t1r2", author: "maya_lin", minutesAgo: 250, replyTo: "t1", body: "Same here. Is there a livestream?" },
  { key: "t1r3", author: "theo_dev", minutesAgo: 240, replyTo: "t1r2", body: "Yes, the link will be on the event page." },
  { key: "t1r4", author: "gnome_lab", minutesAgo: 200, replyTo: "t1", body: "We'll demo a new realm there 👀" },
  {
    key: "m1",
    author: "maya_lin",
    minutesAgo: 120,
    body: "First week on gno.land and my posts are already on chain. Feels good. #gnoland",
    gnodBy: ["theo_dev", "nadia_r", "kenji_m", "gnome_lab"],
  },
  { key: "n2", author: "nadia_r", minutesAgo: 60, repostOf: "g1", body: "This tip saved me hours." },
  { key: "m3", author: "maya_lin", minutesAgo: 30, body: "Good morning, dSocial 🌞" },
  // The editorial account: followed by nobody, it shows in every home feed.
  {
    key: "d1",
    author: EDITORIAL_NAME,
    minutesAgo: 3200,
    body: "Welcome to dSocial! Every post lives on gno.land. Say hello with #introduction.",
  },
  { key: "d2", author: EDITORIAL_NAME, minutesAgo: 2900, repostOf: "g2", body: "Good first read for builders:" },
  { key: "d3", author: EDITORIAL_NAME, minutesAgo: 400, body: "Tip: tap a #hashtag to see every post that uses it." },
];

/** The seed posts the guide points at: the one to gnod, the thread to open and reply in, the one with the hashtag. */
export const GUIDE_POSTS = { gnod: "m1", thread: "t1", hashtag: "n1", follow: "k1" };

/** The scripted reply to the user's first post (spec §6.3). */
export const WELCOME_REPLY = { from: "maya_lin", body: "Welcome to dSocial! 👋 Great to see you on #gnoland." };
