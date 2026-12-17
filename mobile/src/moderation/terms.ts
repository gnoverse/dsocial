// The terms of use to show and sign, and the gate that asks the user to accept them before a transaction.
// Pure: no React Native import.

export type Terms = { text: string; hash: string };

/**
 * The terms the realm enforces: the embedded copy when its hash is the realm's (or enforcement is off, hash ""),
 * else the realm's own text, signed with the realm's hash.
 */
export async function chooseTerms(embedded: Terms, realmHash: string, fetchText: () => Promise<string>): Promise<Terms> {
  if (realmHash === "" || realmHash === embedded.hash) return embedded;
  return { text: await fetchText(), hash: realmHash };
}

/**
 * One terms sheet for every action waiting on it: each `request()` resolves with the user's single `answer()`,
 * true when the terms were accepted (on chain), false when not.
 */
export function createTermsGate() {
  let waiting: ((accepted: boolean) => void)[] = [];
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((f) => f());

  return {
    request(): Promise<boolean> {
      return new Promise<boolean>((resolve) => {
        const opening = waiting.length === 0;
        waiting = [...waiting, resolve];
        if (opening) changed();
      });
    },
    isOpen: (): boolean => waiting.length > 0,
    answer(accepted: boolean) {
      if (waiting.length === 0) return;
      const resolves = waiting;
      waiting = [];
      changed();
      resolves.forEach((resolve) => resolve(accepted));
    },
    subscribe(f: () => void): () => void {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  };
}

export const termsGate = createTermsGate();
