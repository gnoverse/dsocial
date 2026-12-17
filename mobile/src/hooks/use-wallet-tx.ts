import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useStore } from "react-redux";
import { loadModeration, reportFeedback, selectIsGuest, selectLastTx, useAppDispatch, useAppSelector } from "@gno/redux";
import { activeBan, banMessage, mustAcceptTerms } from "@gno/moderation/state";
import { termsGate } from "@gno/moderation/terms";

/** How long to wait for the wallet's answer after the user comes back without one. */
const ANSWER_GRACE_MS = 3000;

/**
 * The checks before a transaction. "write": the terms, and no active ban. "safety" (block, mute, report): the terms
 * only, since a banned user can still protect themselves. "none": no check (the terms sheet's own AcceptTerms).
 */
export type TxGate = "write" | "safety" | "none";

/**
 * Send a transaction through the wallet and follow its outcome.
 *
 * `send` takes a thunk action made of makeCallTx, after the checks of `gate`. `pending` is true until the
 * transaction is in a block, refused or failed (the user is told why elsewhere, see feedbackReporter).
 * `onFailed`: the wallet refused, the transaction failed, or the wallet couldn't be opened.
 */
export const useWalletTx = (onCommitted: () => void, onFailed?: () => void) => {
  const dispatch = useAppDispatch();
  const store = useStore<any>();
  const lastTx = useAppSelector(selectLastTx);
  const guest = useAppSelector(selectIsGuest);

  const [requestState, setRequestState] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);

  const isMine = requestState !== undefined && lastTx?.state === requestState;
  const status = isMine ? lastTx?.status : undefined;

  useEffect(() => {
    if (status === "broadcasting") {
      setPending(true);
    } else if (status === "committed" || status === "failed") {
      setRequestState(undefined);
      setPending(false);
      // The moderation state is loaded again on either outcome, see moderationReloader.
      if (status === "committed") onCommitted();
      else onFailed?.();
    }
  }, [status]);

  // The wallet might never answer. If the user comes back without an answer, stop waiting but still
  // accept a late one.
  useEffect(() => {
    if (!pending || status) return;

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const subscription = AppState.addEventListener("change", (appState) => {
      clearTimeout(timeout);
      if (appState === "active") timeout = setTimeout(() => setPending(false), ANSWER_GRACE_MS);
    });
    return () => {
      clearTimeout(timeout);
      subscription.remove();
    };
  }, [pending, status]);

  // True when the action may go to the wallet. Every transaction of the app goes through here.
  const passes = async (gate: TxGate): Promise<boolean> => {
    if (gate === "none") return true;
    const read = () => store.getState().moderation;
    let { support, me } = read();
    let fresh = false;
    // Not known yet (the first load is still running, or failed): ask now.
    if (support === "unknown" || (support === "supported" && !me)) {
      await dispatch(loadModeration());
      ({ support, me } = read());
      fresh = true;
    }
    // An old realm, or still unknown: the realm enforces its own rules anyway.
    if (support !== "supported" || !me) return true;

    let ban = gate === "write" ? activeBan(me, new Date()) : undefined;
    // The ban might be over (lifted early): ask the realm again before refusing.
    if (ban && !fresh) {
      await dispatch(loadModeration());
      ({ support, me } = read());
      if (support !== "supported" || !me) return true;
      ban = activeBan(me, new Date());
    }
    if (ban) {
      dispatch(reportFeedback("error", banMessage(ban)));
      return false;
    }
    // One sheet for every action waiting on it. On cancel, the action is not sent.
    if (mustAcceptTerms(me)) return termsGate.request();
    return true;
  };

  const send = async (action: unknown, gate: TxGate = "write") => {
    // The screens hide their actions from a guest. This is in case one is still reachable.
    if (guest) {
      dispatch(reportFeedback("error", "Sign in to do this."));
      return;
    }
    if (!(await passes(gate))) return;
    setPending(true);
    try {
      setRequestState(await dispatch(action).unwrap());
    } catch {
      setPending(false);
      onFailed?.();
    }
  };

  return { send, pending };
};
