#!/bin/sh
# Run the tx-indexer, from an empty database whenever the chain is a new one.
#
# gnodev starts a new chain each time it restarts: it replays the past transactions in a new
# genesis and the block heights start again from 1. The tx-indexer would keep the old chain's
# transactions and wait for blocks above its old height, missing all the new ones. So identify the
# chain by the hash of its block 1, and start again from scratch when it changes.
#
# Environment: REMOTE (the node's RPC, required), DATA_DIR (default /data), CHECK_PERIOD (seconds,
# default 30). The arguments are added to `indexer start`.
set -u

: "${REMOTE:?REMOTE must be the node RPC address, e.g. http://gnodev:36657}"
DATA_DIR="${DATA_DIR:-/data}"
CHECK_PERIOD="${CHECK_PERIOD:-30}"
DB_PATH="$DATA_DIR/db"
CHAIN_FILE="$DATA_DIR/chain"
pid=""

log() {
	echo "tx-indexer-entrypoint: $*"
}

# Print the hash of the chain's block 1, or nothing if the node has none (yet) or can't be reached.
chain_id() {
	wget -qO- "$REMOTE/block?height=1" 2>/dev/null | grep -m1 '"hash"' | sed 's/.*"hash": *"\([^"]*\)".*/\1/'
}

start_indexer() {
	indexer start --remote="$REMOTE" --db-path="$DB_PATH" "$@" &
	pid=$!
}

stop_indexer() {
	if [ -n "$pid" ]; then
		kill -TERM "$pid" 2>/dev/null
		wait "$pid"
	fi
}

reset_data() {
	log "new chain (block 1: $1), starting from an empty database"
	find "$DATA_DIR" -mindepth 1 -delete
	echo "$1" >"$CHAIN_FILE"
}

trap 'stop_indexer; exit 0' TERM INT

mkdir -p "$DATA_DIR"
known=$(cat "$CHAIN_FILE" 2>/dev/null || true)
current=$(chain_id)
if [ -n "$current" ] && [ "$current" != "$known" ]; then
	reset_data "$current"
	known=$current
fi

start_indexer "$@"
while true; do
	# Sleep in the background, so that the trap runs right away.
	sleep "$CHECK_PERIOD" &
	wait $!

	if ! kill -0 "$pid" 2>/dev/null; then
		wait "$pid"
		status=$?
		log "the tx-indexer exited ($status)"
		exit "$status"
	fi

	current=$(chain_id)
	if [ -n "$current" ] && [ "$current" != "$known" ]; then
		stop_indexer
		reset_data "$current"
		known=$current
		start_indexer "$@"
	fi
done
