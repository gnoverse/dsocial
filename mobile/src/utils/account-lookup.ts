// Which account a profile route's name opens. Imports nothing, for Node's test runner.

/** A bech32 address of gno.land. */
export const ADDRESS_PATTERN = /^g1[02-9ac-hj-np-z]{38}$/;

export type FoundAccount = { name: string; bech32: string };

export type AccountLookups = {
  /** The account registered under the name in r/sys/users, unless hidden by moderation. */
  byName: (name: string) => Promise<FoundAccount | undefined>;
  /** The same by address: the name the account registered, if any. */
  byAddress: (bech32: string) => Promise<FoundAccount | undefined>;
  /** Whether the dSocial realm holds posts or follows for the address. */
  known: (bech32: string) => Promise<boolean>;
  /** Whether moderation hid the account. */
  hidden: (bech32: string) => Promise<boolean>;
};

/**
 * The account of a name, as search lists it. The realm lists an account which posted before registering a name under
 * its address, which r/sys/users doesn't know as a name: such an address opens the account by its address, under the
 * name it registered since if any, unless the realm doesn't know it or moderation hid it. ownAddress, the signed-in
 * account's, opens even when the realm doesn't know it yet: before its first post or follow.
 */
export async function lookUpAccount(name: string, lookups: AccountLookups, ownAddress?: string): Promise<FoundAccount | undefined> {
  if (!ADDRESS_PATTERN.test(name)) return lookups.byName(name);
  const named = await lookups.byAddress(name);
  if (named) return named;
  if (await lookups.hidden(name)) return undefined;
  if (name !== ownAddress && !(await lookups.known(name))) return undefined;
  return { name, bech32: name };
}
