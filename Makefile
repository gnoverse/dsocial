# Gno toolchain pinned to onyx-1's release (v1.8.1-rc.1).
GNO_COMMIT := 296f29ac3a70e2110bdc84c0975aa43625b31132
GNO_DIR    := $(CURDIR)/.gno
GNO_BIN    := $(GNO_DIR)/bin/gno
EXAMPLES   := $(GNO_DIR)/examples
PKG_MOD    := gno.land/p/nym-berty000/moderation/v0
PKG_REALM  := gno.land/r/berty/social

.PHONY: gno.setup gno.prepare gno.test gno.lint

gno.setup:
	@if [ ! -d $(GNO_DIR)/.git ]; then git init -q $(GNO_DIR) && git -C $(GNO_DIR) remote add origin https://github.com/gnolang/gno; fi
	@if [ "$$(git -C $(GNO_DIR) rev-parse HEAD 2>/dev/null)" != "$(GNO_COMMIT)" ]; then \
		git -C $(GNO_DIR) fetch --depth 1 origin $(GNO_COMMIT) && git -C $(GNO_DIR) checkout -q FETCH_HEAD; fi
	cd $(GNO_DIR) && GOBIN=$(GNO_DIR)/bin go install ./gnovm/cmd/gno

# Mirror CI: sync the packages into the pinned gno examples workspace.
gno.prepare:
	@test -x $(GNO_BIN) || { echo "run 'make gno.setup' first"; exit 1; }
	mkdir -p $(EXAMPLES)/$(PKG_MOD) $(EXAMPLES)/$(PKG_REALM)
	rsync -a --delete moderation/ $(EXAMPLES)/$(PKG_MOD)/
	rsync -a --delete realm/ $(EXAMPLES)/$(PKG_REALM)/

gno.test: gno.prepare
	cd $(EXAMPLES) && GNOROOT=$(GNO_DIR) $(GNO_BIN) test -v ./$(PKG_MOD) ./$(PKG_REALM)

gno.lint: gno.prepare
	cd $(EXAMPLES) && GNOROOT=$(GNO_DIR) $(GNO_BIN) lint ./$(PKG_MOD) ./$(PKG_REALM)
