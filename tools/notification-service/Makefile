src := $(wildcard ./*.go) go.mod go.sum

#### API ####

api/gen: api/notificationservice.proto
	buf generate api
	touch api/gen

# The indexer's client, from the indexer's proto in this repository.
api/gen/indexer: ../indexer-service/api/indexerservice.proto
	buf generate ../indexer-service/api --template buf.gen.indexer.yaml
	touch api/gen/indexer

api.build: api/gen api/gen/indexer
.PHONY: api.build

api.push: api.build
	buf push api
.PHONY: api.push

#### BUILD ####

build/notification: $(src)
	mkdir -p build
	go build -o build/notification .

build: build/notification
.PHONY: build

#### CLEAN ####

clean:
	rm -rf build
