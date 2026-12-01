# The tx-indexer, restarted from an empty database whenever the chain is a new one (see
# entrypoint.sh). Built from its source, given as the build context "tx-indexer" (see the
# Makefile): its own image has no shell, and its Dockerfile uses a Go older than its go.mod's.

FROM golang:1.24-alpine AS builder

WORKDIR /src
COPY --from=tx-indexer . .
RUN CGO_ENABLED=0 go build -buildvcs=false -o /indexer ./cmd

FROM alpine:3.20

COPY --from=builder /indexer /usr/local/bin/indexer
COPY entrypoint.sh /usr/local/bin/tx-indexer-entrypoint

ENTRYPOINT [ "/usr/local/bin/tx-indexer-entrypoint" ]
