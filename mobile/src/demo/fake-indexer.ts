// Demo mode's indexer: the home feed from the world, as IndexerContext.getHomePosts returns it. Imports nothing from
// React Native, for Node's test runner.
import type { World } from "./world.ts";
import { formatUserAndPostIDs } from "../utils/realm-queries.ts";

export const createFakeIndexer = (world: World) => ({
  getHomePosts: async (userPostAddr: string, startIndex: bigint, endIndex: bigint): Promise<[number, string]> => {
    const { n, items } = world.homePosts(userPostAddr, Number(startIndex), Number(endIndex));
    return [n, formatUserAndPostIDs(items)];
  },
});
