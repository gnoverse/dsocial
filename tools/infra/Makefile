# dSocial's services (indexer, notification), one instance per chain. See README.md.
# Every target takes NET, the instance: onyx or berty (its settings are in NET.env).
NETS    := onyx berty
NET     ?=
COMPOSE  = NET=$(NET) docker compose --env-file $(NET).env

.PHONY: help up down restart logs ps check

help:
	@echo "make up NET=<net>       build the images from this checkout and start the instance"
	@echo "make down NET=<net>     stop it (its data in ./data/<net> stays)"
	@echo "make restart NET=<net>  down, then up"
	@echo "make logs NET=<net>     follow its logs"
	@echo "make ps NET=<net>       show its services"
	@echo "<net>: $(NETS)"

up: check
	@net=$$(sed -n 's/^TX_INDEXER_NETWORK=//p' $(NET).env); \
	docker network inspect "$$net" >/dev/null 2>&1 || { echo "no Docker network $$net: start the chain's tx-indexer first (Berty's infra repository)"; exit 1; }
	$(COMPOSE) up -d --build

down: check
	$(COMPOSE) down

restart: down up

logs: check
	$(COMPOSE) logs -f

ps: check
	$(COMPOSE) ps

check:
	@case " $(NETS) " in *" $(NET) "*) ;; *) echo "NET must be one of: $(NETS) (e.g. make up NET=onyx)"; exit 1;; esac
	@test -f $(NET).env || { echo "copy $(NET).env.example to $(NET).env and adjust it first"; exit 1; }
