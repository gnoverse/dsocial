import { isAnyOf } from "@reduxjs/toolkit";
import { broadcastTx, demoSigned } from "../features/linkingSlice";
import { loadModeration } from "../features/moderationSlice";

// A transaction in a block may have changed the account's moderation state (accepted terms, a block, a muted
// word…); a refused one may tell that the state the app has is old (new terms, a ban, an early unban).
const txOutcome = isAnyOf(broadcastTx.fulfilled, broadcastTx.rejected, demoSigned.fulfilled, demoSigned.rejected);

// The `redux` directory shadows the package's types, so RTK's Middleware type is not usable here.
type AnyAction = { type: string };

/**
 * Load the moderation state again after every transaction's outcome.
 *
 * This isn't in the screens since the outcome comes after a round trip through the wallet, when the screen which
 * made the request may be gone (and a block must hide the posts at once).
 */
export const moderationReloader =
  (store: { dispatch: (action: unknown) => unknown }) =>
  (next: (action: AnyAction) => unknown) =>
  (action: AnyAction) => {
    const result = next(action);
    if (txOutcome(action)) store.dispatch(loadModeration());
    return result;
  };
