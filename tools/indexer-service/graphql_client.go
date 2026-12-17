package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"time"

	"github.com/Khan/genqlient/graphql"
	"github.com/gorilla/websocket"
	"go.uber.org/zap"
)

// The index is built from the social realm's transactions which the tx-indexer serves: the past
// ones, then the new ones from a subscription. When anything goes wrong (the connection drops, the
// tx-indexer restarts, the chain is reset), the index is built again from scratch.

const (
	minRetryDelay = time.Second
	maxRetryDelay = 30 * time.Second
	// How often to check that the tx-indexer is still there and on the same chain.
	watchdogPeriod = time.Minute
	// A connection which doesn't answer a ping for this long is dead.
	wsPongTimeout = 90 * time.Second
	wsPingPeriod  = 30 * time.Second
)

var (
	errChainReset         = errors.New("the tx-indexer went back to a lower block height: the chain was reset")
	errSubscriptionClosed = errors.New("the subscription was closed")
)

// txPosition orders the transactions.
type txPosition struct {
	height int
	index  int
}

func (p txPosition) after(o txPosition) bool {
	return p.height > o.height || (p.height == o.height && p.index > o.index)
}

// run keeps the index up to date until the service is closed.
func (s *indexerService) run() {
	delay := minRetryDelay
	for {
		started := time.Now()
		err := s.sync(s.ctx)
		if s.ctx.Err() != nil {
			return
		}
		if errors.Is(err, errChainReset) {
			s.lastSeen = txPosition{}
		}
		if time.Since(started) > maxRetryDelay {
			// It worked for a while: retry quickly.
			delay = minRetryDelay
		}
		s.logger.Error("indexing stopped, starting again", zap.Error(err), zap.Duration("in", delay))
		select {
		case <-time.After(delay):
		case <-s.ctx.Done():
			return
		}
		delay = min(delay*2, maxRetryDelay)
	}
}

// sync builds a new index from the past transactions, then updates it with the new ones until an
// error happens.
func (s *indexerService) sync(ctx context.Context) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	wsURL, err := websocketURL(s.remoteAddr)
	if err != nil {
		return err
	}
	wsClient := graphql.NewClientUsingWebSocket(wsURL, &MyDialer{Dialer: websocket.DefaultDialer}, nil)
	errChan, err := wsClient.StartWebSocket(ctx)
	if err != nil {
		return fmt.Errorf("websocket: %w", err)
	}

	// Subscribe before reading the past transactions, so that none is missed in between. Those
	// received twice are skipped thanks to their position.
	dataChan, _, err := subscribeTransactions(ctx, wsClient, s.realm)
	if err != nil {
		closeWebSocket(wsClient, errChan, nil)
		return fmt.Errorf("subscribe: %w", err)
	}
	defer closeWebSocket(wsClient, errChan, dataChan)

	type pastResult struct {
		resp *getTransactionsResponse
		err  error
	}
	pastChan := make(chan pastResult, 1)
	go func() {
		resp, err := getTransactions(ctx, s.graphQLClient, s.realm)
		pastChan <- pastResult{resp, err}
	}()

	var (
		ix         *index
		last       txPosition
		pending    []subscribeTransactionsGetTransactionsTransaction
		lastHeight int
	)
	watchdog := time.NewTicker(watchdogPeriod)
	defer watchdog.Stop()

	// applyNew applies a transaction from the subscription and returns its effects, to publish.
	applyNew := func(tx subscribeTransactionsGetTransactionsTransaction) []effect {
		pos := txPosition{tx.Block_height, tx.Index}
		if !pos.after(last) {
			return nil // Already in the past transactions.
		}
		last = pos
		s.lastSeen = pos
		return s.applyTx(ix, pos, tx.Messages, tx.Response, true)
	}

	for {
		select {
		case past := <-pastChan:
			if past.err != nil {
				return fmt.Errorf("getTransactions: %w", past.err)
			}
			txs := past.resp.GetTransactions
			sort.SliceStable(txs, func(i, j int) bool {
				return txPosition{txs[j].Block_height, txs[j].Index}.after(txPosition{txs[i].Block_height, txs[i].Index})
			})

			// Replies which came while we were reconnecting are new to the subscribers.
			previouslySeen := s.lastSeen
			ix = newIndex(s.realm)
			ix.editorial = s.editorial
			var fresh []effect
			for _, tx := range txs {
				pos := txPosition{tx.Block_height, tx.Index}
				isNew := previouslySeen != (txPosition{}) && pos.after(previouslySeen)
				fresh = append(fresh, s.applyTx(ix, pos, tx.Messages, tx.Response, isNew)...)
				last = pos
			}
			s.lastSeen = last
			for _, tx := range pending {
				fresh = append(fresh, applyNew(tx)...)
			}
			pending = nil
			s.index.Store(ix)
			// Publish only once the new index is visible: a client which replays the reports from
			// the index when it connects must find there those it may have missed live.
			s.publish(fresh)
			s.logger.Info("indexed the past transactions", zap.Int("count", len(txs)), zap.Int("height", last.height))

		case msg, ok := <-dataChan:
			if !ok {
				return errSubscriptionClosed
			}
			if msg.Errors != nil {
				return fmt.Errorf("subscription: %w", msg.Errors)
			}
			if msg.Data == nil {
				continue
			}
			if ix == nil {
				pending = append(pending, msg.Data.GetTransactions)
				continue
			}
			s.publish(applyNew(msg.Data.GetTransactions))

		case err := <-errChan:
			return fmt.Errorf("websocket: %w", err)

		case <-watchdog.C:
			resp, err := latestBlockHeight(ctx, s.graphQLClient)
			if err != nil {
				return fmt.Errorf("latestBlockHeight: %w", err)
			}
			if resp.LatestBlockHeight < lastHeight {
				return errChainReset
			}
			lastHeight = resp.LatestBlockHeight

		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// applyTx applies the realm's calls of a transaction to ix. When the transaction is new, it returns
// their effects, for the caller to publish once ix is visible (see publish).
func (s *indexerService) applyTx(ix *index, pos txPosition, messages []CallInfoMessagesTransactionMessage, response CallInfoResponseTransactionResponse, isNew bool) []effect {
	var effects []effect
	for _, m := range messages {
		msgCall, ok := m.Value.(*CallInfoMessagesTransactionMessageValueMsgCall)
		// The tx-indexer's pkg_path filter also lets other transactions through (e.g. those with a
		// message type it can't decode): check it here.
		if !ok || msgCall.Pkg_path != s.realm {
			continue
		}
		out, err := ix.apply(call{Func: msgCall.Func, Caller: msgCall.Caller, Args: msgCall.Args, Data: response.Data, Pos: pos})
		if err != nil {
			s.logger.Error("cannot index the call", zap.String("func", msgCall.Func), zap.Error(err))
			continue
		}
		if isNew && out != (effect{}) {
			effects = append(effects, out)
		}
	}
	return effects
}

// publish sends the effects to the subscribers of their streams.
func (s *indexerService) publish(effects []effect) {
	for _, e := range effects {
		if e.reply != nil {
			s.replies.publish(e.reply)
		}
		if e.report != nil {
			s.reports.publish(e.report)
		}
	}
}

// closeWebSocket closes the connection. The client's goroutines send to unbuffered channels (errors
// and data) and would block forever if nobody read them: drain them for a while.
func closeWebSocket(wsClient graphql.WebSocketClient, errChan chan error, dataChan chan subscribeTransactionsWsResponse) {
	go func() {
		for {
			select {
			case <-errChan:
			case <-dataChan:
			case <-time.After(wsPongTimeout):
				return
			}
		}
	}()
	go wsClient.CloseWebSocket()
}

func websocketURL(addr string) (string, error) {
	url, err := url.Parse(addr)
	if err != nil {
		return "", err
	}

	var wsScheme string
	switch url.Scheme {
	case "https", "wss":
		wsScheme = "wss"
	case "http", "ws":
		wsScheme = "ws"
	default:
		return "", fmt.Errorf("the tx-indexer address must be an http(s) URL: %q", addr)
	}

	return fmt.Sprintf("%s://%s%s", wsScheme, url.Host, url.Path), nil
}

type MyDialer struct {
	*websocket.Dialer
}

// DialContext opens the connection and keeps it alive with pings: a connection which doesn't
// answer is closed, which makes the client report an error.
func (md *MyDialer) DialContext(ctx context.Context, urlStr string, requestHeader http.Header) (graphql.WSConn, error) {
	conn, _, err := md.Dialer.DialContext(ctx, urlStr, requestHeader)
	if err != nil {
		return nil, err
	}

	conn.SetReadDeadline(time.Now().Add(wsPongTimeout))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(wsPongTimeout))
	})
	go func() {
		ticker := time.NewTicker(wsPingPeriod)
		defer ticker.Stop()
		for range ticker.C {
			// WriteControl may be called concurrently with the other methods.
			if err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(wsPingPeriod)); err != nil {
				return // Closed.
			}
		}
	}()

	return conn, nil
}
