# The tx-indexer, restarted from an empty database whenever the chain is a new one (see
# entrypoint.sh). Built from its source, given as the build context "tx-indexer" (see the
# Makefile): its own image has no shell.

FROM golang:1.25-alpine AS builder

# Use the Go version which the tx-indexer's go.mod requires, which moves with its updates.
ENV GOTOOLCHAIN=auto

WORKDIR /src
COPY --from=tx-indexer . .
RUN CGO_ENABLED=0 go build -buildvcs=false -o /indexer ./cmd

FROM alpine:3.20

COPY --from=builder /indexer /usr/local/bin/indexer
COPY entrypoint.sh /usr/local/bin/tx-indexer-entrypoint

ENTRYPOINT [ "/usr/local/bin/tx-indexer-entrypoint" ]
