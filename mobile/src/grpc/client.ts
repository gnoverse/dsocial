import { createClient } from "@connectrpc/connect";
import { createWebTransport } from "./transport_web";
import { IndexerService } from "@gno/grpc/gen/indexerservice_pb";
import { NotificationService } from "@gno/grpc/gen/notificationservice_pb";

// Create an indexer client
export function createIndexerClient(address: string) {
  return createClient(
    IndexerService,
    createWebTransport({
      baseUrl: address
    })
  );
}

// Create an push notitication client
export function createNotificationClient(address: string) {
  return createClient(
    NotificationService,
    createWebTransport({
      baseUrl: address,
    })
  );
}
