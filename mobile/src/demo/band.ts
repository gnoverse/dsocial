// Where demo mode's DEMO band is not drawn. Imports nothing, for Node's test runner.

/**
 * iOS modal sheets start under the status bar, where the band would cover their grabber and Cancel / Close: the
 * routes presented as modals (app/_layout.tsx, app/[account]/_layout.tsx), matched whole so that a hashtag or a post
 * id never is one.
 */
const IOS_SHEETS = ["/post", "/repost", "/push-notifications", "/account/following", "/account/followers"];

export const hidesBandOnIos = (pathname: string): boolean => IOS_SHEETS.includes(pathname);

/** The room the band takes under the top safe area: `band` where it is drawn, 0 where it is not. */
export const bandRoom = (s: { on: boolean; ios: boolean; pathname: string }, band: number): number =>
  s.on && !(s.ios && hidesBandOnIos(s.pathname)) ? band : 0;
