# Gno toolchain pinned to onyx-1's release (v1.8.1-rc.1).
GNO_COMMIT := 296f29ac3a70e2110bdc84c0975aa43625b31132
GNO_DIR    := $(CURDIR)/.gno
GNO_BIN    := $(GNO_DIR)/bin/gno
EXAMPLES   := $(GNO_DIR)/examples
PKG_MOD    := gno.land/p/nym-berty000/moderation/v0
PKG_REALM  := gno.land/r/nym-berty000/social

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

# Run the realm integration tests against a local gnodev, like CI.
# Patches realm/gnomod.toml to test1's namespace and the realm's initialAdmin to
# test1 (whose key the tests hold), and restores both afterwards with git
# checkout: it refuses to run while either file has uncommitted changes.
TEST1_ADDR := g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5

.PHONY: gno.integration
gno.integration:
	@if lsof -i :26657 >/dev/null 2>&1; then echo "port 26657 is already in use"; exit 1; fi
	@if [ -n "$$(git status --porcelain -- realm/gnomod.toml realm/moderation.gno)" ]; then \
		echo "realm/gnomod.toml or realm/moderation.gno has uncommitted changes, which this run would discard: commit or stash them first"; exit 1; fi
	cd $(GNO_DIR) && GOBIN=$(GNO_DIR)/bin go install ./gno.land/cmd/gnokey
	cd $(GNO_DIR)/contribs/gnodev && GOBIN=$(GNO_DIR)/bin go install .
	@trap 'kill $$PID 2>/dev/null; git checkout realm/gnomod.toml realm/moderation.gno' EXIT INT TERM; \
	perl -pi -e 's|module = "$(PKG_REALM)"|module = "gno.land/r/$(TEST1_ADDR)/social"|' realm/gnomod.toml; \
	perl -pi -e 's|^const initialAdmin = address\("g1[a-z0-9]+"\)|const initialAdmin = address("$(TEST1_ADDR)")|' realm/moderation.gno; \
	grep -q 'initialAdmin = address("$(TEST1_ADDR)")' realm/moderation.gno || { echo "could not patch initialAdmin"; exit 1; }; \
	GNOROOT=$(GNO_DIR) $(GNO_DIR)/bin/gnodev staging --no-web --no-watch --paths gno.land/r/sys/namereg/v0 moderation/ realm/ > $(GNO_DIR)/gnodev.log 2>&1 & PID=$$!; \
	for i in $$(seq 1 90); do curl -sf http://localhost:26657/status >/dev/null 2>&1 && break; sleep 1; done; \
	curl -sf http://localhost:26657/status >/dev/null 2>&1 || { echo "gnodev did not start"; cat $(GNO_DIR)/gnodev.log; exit 1; }; \
	GNOKEY=$(GNO_DIR)/bin/gnokey PKG_PATH=gno.land/r/$(TEST1_ADDR)/social ./realm/tests/test.sh
