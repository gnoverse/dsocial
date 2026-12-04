// Demo mode's wallet: the transactions waiting for the user's Sign or Reject on the simulated Gnokey Mobile sheet.
// Imports nothing from React Native, for Node's test runner.
import type { WorldCall } from "./world.ts";

export type SignRequest = { state: string; epoch: number; call: WorldCall; signer: string };

export function createWalletRequests() {
  let queue: SignRequest[] = [];
  let counter = 0;
  const signing = new Set<string>();
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((f) => f());

  return {
    /** Queues a request and returns its `state`, as the real wallet's launch link does. */
    open(call: WorldCall, signer: string, epoch: number): string {
      const state = `demo-${++counter}`;
      queue = [...queue, { state, epoch, call, signer }];
      changed();
      return state;
    },
    current: (): SignRequest | undefined => queue[0],
    /** True the first time only: Sign tapped twice signs once. */
    startSigning(state: string): boolean {
      if (signing.has(state) || !queue.some((r) => r.state === state)) return false;
      signing.add(state);
      return true;
    },
    done(state: string) {
      queue = queue.filter((r) => r.state !== state);
      signing.delete(state);
      changed();
    },
    clear() {
      queue = [];
      signing.clear();
      changed();
    },
    subscribe(f: () => void): () => void {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  };
}

export const walletRequests = createWalletRequests();

/** A request made in another demo (left or restarted since) must not touch the current one. */
export const isCurrentEpoch = (request: SignRequest, epoch: number): boolean => request.epoch === epoch;

/** A data URI is shown as its type and decoded size: an avatar is tens of KB of base64. */
const shorten = (value: string): string => {
  const m = value.match(/^data:([^;,]+)[^,]*,(.*)$/s);
  if (!m) return value;
  return `data:${m[1]}… (${Math.round((m[2].length * 3) / 4 / 1024)} KB)`;
};

/** The transaction as the sheet shows it. */
export const describeCall = (call: WorldCall): { path: string; fn: string; args: [string, string][] } => ({
  path: call.packagePath,
  fn: call.fnc,
  args: call.args.map(([name, value]) => [name, shorten(value)]),
});
