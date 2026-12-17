// Report reasons and the checks the realm applies to a report's comment and to muted words. Pure: no React Native import.

export type ReasonKey =
  | "illegal"
  | "violence"
  | "harassment"
  | "hate"
  | "sexual"
  | "privacy"
  | "spam"
  | "copyright"
  | "other";

/** In the realm's order. */
export const REASONS: readonly { key: ReasonKey; label: string }[] = [
  { key: "illegal", label: "Illegal content" },
  { key: "violence", label: "Threats or violence" },
  { key: "harassment", label: "Harassment" },
  { key: "hate", label: "Hate" },
  { key: "sexual", label: "Sexual content" },
  { key: "privacy", label: "Private information or impersonation" },
  { key: "spam", label: "Spam or scam" },
  { key: "copyright", label: "Copyright infringement" },
  { key: "other", label: "Other" },
];

export const MAX_COMMENT_BYTES = 500;
export const MAX_MUTED_WORDS = 100;
export const MAX_WORD_BYTES = 50;

const byteLength = (s: string): number => new TextEncoder().encode(s).length;

export const reasonLabel = (key: string): string => REASONS.find((r) => r.key === key)?.label ?? key;

/** The error to show for a report, or undefined if it is valid. */
export const checkReport = (reason: ReasonKey | undefined, comment: string): string | undefined => {
  if (!reason) {
    return "Choose a reason.";
  }
  if (reason === "other" && comment.trim() === "") {
    return "Add a comment to explain.";
  }
  if (byteLength(comment) > MAX_COMMENT_BYTES) {
    return `The comment is longer than ${MAX_COMMENT_BYTES} bytes.`;
  }
  return undefined;
};

/** A muted word as the realm stores it: trimmed and lowercased. */
export const canonicalWord = (word: string): string => word.trim().toLowerCase();

/** Trims and lowercases a word to mute, or says why it cannot be muted. */
export const normalizeWord = (word: string, muted: readonly string[]): { word: string } | { error: string } => {
  const w = canonicalWord(word);
  if (w === "") {
    return { error: "Enter a word or a phrase." };
  }
  if (byteLength(w) > MAX_WORD_BYTES) {
    return { error: `A word can be at most ${MAX_WORD_BYTES} bytes.` };
  }
  if (muted.includes(w)) {
    return { error: "You already mute this word." };
  }
  if (muted.length >= MAX_MUTED_WORDS) {
    return { error: `You can mute at most ${MAX_MUTED_WORDS} words.` };
  }
  return { word: w };
};
