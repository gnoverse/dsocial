// The "Posts from dSocial" switch: whether the home feed shows the editorial account's posts. Imports nothing, for
// Node's test runner; dsocial-posts-store.ts wires it to the phone's storage and to demo mode.

type Stored = { show?: boolean };

/**
 * On until turned off, stored per device. In demo mode (session() gives the demo's world), its own value instead: on
 * at each new demo and never stored, so that trying it there leaves the real app as it was.
 */
export const createDsocialPostsSwitch = (deps: {
  read: () => Stored;
  write: (value: Stored) => void;
  session: () => object | undefined;
}) => {
  let stored: boolean | undefined;
  let demo: { session: object; show: boolean } | undefined;
  return {
    get(): boolean {
      const session = deps.session();
      if (session) return demo?.session === session ? demo.show : true;
      return (stored ??= deps.read().show ?? true);
    },
    set(show: boolean): void {
      const session = deps.session();
      if (session) {
        demo = { session, show };
        return;
      }
      stored = show;
      deps.write({ show });
    },
  };
};
