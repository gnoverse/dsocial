// The route of a post's screen. The opened post is one global (setPostToReply), but these screens stack (a reply
// opened from its thread): each one shows the global only while it is the post its route names, and keeps it after.
// Imports nothing from React Native, for Node's test runner.

type PostKey = { id: string | number; user_posts_addr: string };

/** The post's screen: its id and the owner of its thread (a reply's creator may be someone else). */
export const postRoute = (p: PostKey) => ({
  pathname: "/post/[post_id]" as const,
  params: { post_id: String(p.id), address: p.user_posts_addr },
});

/** Whether the opened post `p` is the one a post screen's route names (a route that names none takes any). */
export const isRoutePost = (params: { post_id?: string; address?: string }, p: PostKey): boolean =>
  params.post_id === undefined ||
  (params.post_id === String(p.id) && (params.address === undefined || params.address === p.user_posts_addr));
