import { blockTx, selectAccount, selectIsGuest, unblockTx, useAppSelector } from "@gno/redux";
import { confirmBlock } from "@gno/components/demo/confirm";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { useSignInAlert } from "@gno/hooks/use-sign-in";

/**
 * Block or unblock an account. Blocking asks first; a guest is asked to sign in. After the commit the moderation
 * state reloads (see useWalletTx), which hides or shows the account's posts.
 */
export const useBlock = (onCommitted?: () => void) => {
  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const signInAlert = useSignInAlert();
  const tx = useWalletTx(() => onCommitted?.());

  const block = async (address: string, name: string) => {
    if (tx.pending) return;
    if (guest) return signInAlert("Sign in to block accounts.");
    if (!account) return;
    if (!(await confirmBlock(name))) return;
    await tx.send(blockTx({ address, callerAddressBech32: account.bech32 }), "safety");
  };

  const unblock = async (address: string) => {
    if (tx.pending) return;
    if (guest) return signInAlert("Sign in to block accounts.");
    if (!account) return;
    await tx.send(unblockTx({ address, callerAddressBech32: account.bech32 }), "safety");
  };

  return { block, unblock, pending: tx.pending };
};
