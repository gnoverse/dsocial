// The order of the replies under an opened post, as X does by default: the post's author's own replies first, oldest
// first, so that a thread reads on; then the others, the most gnodded first, the oldest first among equals. A reply's
// id comes from the thread owner's counter: a smaller one is older.

type Reply = { id: string; n_gnods: number; user: { address: unknown } };

export function orderReplies<T extends Reply>(replies: T[], author: string): T[] {
  const byAuthor = (r: Reply) => (String(r.user.address) === author ? 0 : 1);
  return [...replies].sort(
    (a, b) =>
      byAuthor(a) - byAuthor(b) ||
      (byAuthor(a) === 0 ? 0 : b.n_gnods - a.n_gnods) ||
      Number(a.id) - Number(b.id)
  );
}
