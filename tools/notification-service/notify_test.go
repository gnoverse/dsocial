package main

import (
	"context"
	"fmt"
	"sync"
	"testing"

	"connectrpc.com/connect"

	api_gen "github.com/gnoverse/dsocial/tools/notification-service/api/gen/go"
	indexerapi "github.com/gnoverse/dsocial/tools/notification-service/api/gen/indexer"
)

func TestRecipientOf(t *testing.T) {
	for _, tc := range []struct {
		name string
		msg  *indexerapi.StreamPostReplyResponse
		want string
	}{
		{"the author of the replied post", &indexerapi.StreamPostReplyResponse{UserReplyAddr: "carol", UserPostAddr: "bob", RecipientAddr: "alice"}, "alice"},
		{"the thread owner from an older indexer", &indexerapi.StreamPostReplyResponse{UserReplyAddr: "carol", UserPostAddr: "bob"}, "bob"},
		{"nobody when replying to oneself", &indexerapi.StreamPostReplyResponse{UserReplyAddr: "alice", UserPostAddr: "bob", RecipientAddr: "alice"}, ""},
		{"nobody when replying in one's own thread", &indexerapi.StreamPostReplyResponse{UserReplyAddr: "bob", UserPostAddr: "bob"}, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := recipientOf(tc.msg); got != tc.want {
				t.Errorf("recipientOf = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestRemoveToken(t *testing.T) {
	service := initService(t)
	for _, token := range []string{"a", "b", "c"} {
		if err := service.registerDevice("addr", token); err != nil {
			t.Fatal(err)
		}
	}

	if err := service.removeToken("addr", "b"); err != nil {
		t.Fatal(err)
	}
	if err := service.removeToken("addr", "unknown"); err != nil {
		t.Fatal(err)
	}

	tokens, err := service.getPushTokens("addr")
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(tokens) != "[a c]" {
		t.Errorf("tokens = %v, want [a c]", tokens)
	}
}

func TestConcurrentRegistrationsKeepEveryToken(t *testing.T) {
	service := initService(t)
	const n = 20
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if err := service.registerDevice("addr", fmt.Sprintf("token%d", i)); err != nil {
				t.Error(err)
			}
		}(i)
	}
	wg.Wait()

	tokens, err := service.getPushTokens("addr")
	if err != nil {
		t.Fatal(err)
	}
	if len(tokens) != n {
		t.Errorf("got %d tokens, want %d", len(tokens), n)
	}
}

func TestConfigDefaults(t *testing.T) {
	cfg := &Config{}
	if err := cfg.applyOptions(); err != nil {
		t.Fatal(err)
	}
	if cfg.Listen != DEFAULT_LISTEN_ADDR || cfg.DBPath != DEFAULT_DB_PATH || cfg.IndexerAddr != DEFAULT_INDEXER_ADDR {
		t.Errorf("defaults: %+v", cfg)
	}

	cfg = &Config{}
	if err := cfg.applyOptions(WithDBPath("db"), WithIndexerAddr("http://indexer")); err != nil {
		t.Fatal(err)
	}
	if cfg.DBPath != "db" || cfg.IndexerAddr != "http://indexer" || cfg.Listen != DEFAULT_LISTEN_ADDR {
		t.Errorf("with options: %+v", cfg)
	}
}

func TestUnregisterDevice(t *testing.T) {
	service := initService(t)
	for _, token := range []string{"a", "b"} {
		if err := service.registerDevice("addr", token); err != nil {
			t.Fatal(err)
		}
	}

	ctx := context.Background()
	if _, err := service.UnregisterDevice(ctx, connect.NewRequest(&api_gen.UnregisterDeviceRequest{Address: "addr", Token: "a"})); err != nil {
		t.Fatal(err)
	}
	// Unknown address or token: no error.
	for _, req := range []*api_gen.UnregisterDeviceRequest{{Address: "addr", Token: "unknown"}, {Address: "unknown", Token: "a"}} {
		if _, err := service.UnregisterDevice(ctx, connect.NewRequest(req)); err != nil {
			t.Errorf("UnregisterDevice(%v): %v", req, err)
		}
	}
	if _, err := service.UnregisterDevice(ctx, connect.NewRequest(&api_gen.UnregisterDeviceRequest{Address: "addr"})); err == nil {
		t.Error("UnregisterDevice without a token: no error")
	}

	tokens, err := service.getPushTokens("addr")
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(tokens) != "[b]" {
		t.Errorf("tokens = %v, want [b]", tokens)
	}
}
