import { createContext, useContext, useMemo } from "react";
import * as Grpc from "@gno/grpc/client";
import { useActiveNetwork } from "@gno/utils/network-store";
import { formatUserAndPostIDs } from "@gno/utils/realm-queries";
import { useDemo } from "@gno/demo/use-demo";
import { createFakeIndexer } from "@gno/demo/fake-indexer";

import { Client } from "@connectrpc/connect";
import { HelloResponse, HelloStreamResponse } from "@gno/grpc/gen/indexerservice_pb";
import { IndexerService } from "@gno/grpc/gen/indexerservice_pb";

export interface IndexerContextProps {
  /** excludeDsocialPosts: leave out the editorial account's posts, which every home feed shows (unless followed). */
  getHomePosts: (userPostAddr: string, startIndex: bigint, endIndex: bigint, excludeDsocialPosts?: boolean) => Promise<[number, string]>;
  hello: (name: string) => Promise<HelloResponse>;
  helloStream: (name: string) => Promise<AsyncIterable<HelloStreamResponse>>;
  indexerInstance?: Client<typeof IndexerService>;
}

interface IndexerProviderProps {
  children: React.ReactNode;
}

const IndexerContext = createContext<IndexerContextProps | null>(null);

const IndexerProvider: React.FC<IndexerProviderProps> = ({ children }) => {
  const { indexer, label } = useActiveNetwork();
  const world = useDemo((s) => s.world);
  const demoIndexer = useMemo(() => (world ? createFakeIndexer(world) : undefined), [world]);
  const clientInstance = useMemo(() => (indexer ? Grpc.createIndexerClient(indexer) : undefined), [indexer]);

  const getClient = () => {
    if (!clientInstance) {
      throw new Error(`No indexer is set for the network "${label}".`);
    }

    return clientInstance;
  };

  // Call getHomePosts and return [nHomePosts, addrAndIDs] where nHomePosts is the
  // total number of home posts and addrAndIDs is a Go string of the slice of
  // UserAndPostID which to use in qEval `GetJsonTopPostsByID(${addrAndIDs})`.
  const getHomePosts = async (
    userPostAddr: string,
    startIndex: bigint,
    endIndex: bigint,
    excludeDsocialPosts = false
  ): Promise<[number, string]> => {
    if (demoIndexer) return demoIndexer.getHomePosts(userPostAddr, startIndex, endIndex, excludeDsocialPosts);
    const client = getClient();

    const homePostsResult = await client.getHomePosts({
      userPostAddr,
      startIndex,
      endIndex,
      excludeDsocialPosts,
    });
    const homePosts = formatUserAndPostIDs(
      homePostsResult.homePosts.map((p) => ({ userPostAddr: p.userPostAddr, postID: Number(p.postID) }))
    );

    return [Number(homePostsResult.nPosts), homePosts];
  };

  const hello = async (name: string) => {
    const client = getClient();
    return client.hello({ name });
  };

  const helloStream = async (name: string) => {
    const client = getClient();
    return client.helloStream({ name });
  };

  const value = {
    getHomePosts,
    hello,
    helloStream,
    indexerInstance: clientInstance,
  };

  return <IndexerContext.Provider value={value}>{children}</IndexerContext.Provider>;
};

function useIndexerContext() {
  const context = useContext(IndexerContext) as IndexerContextProps;

  if (context === undefined) {
    throw new Error("useIndexerContext must be used within a IndexerProvider");
  }
  return context;
}

export { IndexerProvider, useIndexerContext };
