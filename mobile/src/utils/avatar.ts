// Avatar fallback: an initial on a tint. Imports nothing, for Node's test runner.

export const DEFAULT_AVATAR_URI = "https://www.gravatar.com/avatar/tmp";

export type AvatarTint = { background: string; foreground: string };

export const AVATAR_TINTS: ReadonlyArray<AvatarTint> = [
  { background: "#E6F0FF", foreground: "#0057cc" },
  { background: "#FFE5EE", foreground: "#C2003F" },
  { background: "#E0F7EC", foreground: "#00794a" },
  { background: "#FFF1E0", foreground: "#A34F00" },
  { background: "#1a2740", foreground: "#ffffff" },
];

// True when there is no avatar of the user's own.
export function isDefaultAvatar(uri?: string): boolean {
  return !uri || uri === DEFAULT_AVATAR_URI;
}

// The first letter or digit of the name (after a leading '@'), uppercased, or "?".
export function avatarInitial(name?: string): string {
  const m = (name ?? "").replace(/^@/, "").match(/[\p{L}\p{Nd}]/u);
  return m ? m[0].toUpperCase() : "?";
}

// A tint picked from the name, always the same for the same name.
export function avatarTint(name: string): AvatarTint {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return AVATAR_TINTS[sum % AVATAR_TINTS.length];
}
