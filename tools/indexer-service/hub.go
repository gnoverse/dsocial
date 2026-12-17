package main

import (
	"sync"

	"go.uber.org/zap"
)

// How many items a subscriber may lag behind before it is cut off.
const subscriberBuffer = 100

// hub sends each new item of a stream (replies, reports) to every subscriber.
type hub[T any] struct {
	logger *zap.Logger
	stream string // the RPC's name, for the logs

	mu          sync.Mutex
	subscribers map[chan T]struct{}
}

func newHub[T any](logger *zap.Logger, stream string) *hub[T] {
	return &hub[T]{logger: logger, stream: stream, subscribers: make(map[chan T]struct{})}
}

// subscribe returns the channel of the new items, and the function to call when done.
func (h *hub[T]) subscribe() (<-chan T, func()) {
	ch := make(chan T, subscriberBuffer)
	h.mu.Lock()
	h.subscribers[ch] = struct{}{}
	h.mu.Unlock()

	return ch, func() {
		h.mu.Lock()
		delete(h.subscribers, ch)
		h.mu.Unlock()
	}
}

// publish never blocks. A subscriber which is too slow is cut off: it is unsubscribed and its
// channel closed, so that it knows it missed items (rather than missing them silently).
func (h *hub[T]) publish(v T) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch := range h.subscribers {
		select {
		case ch <- v:
		default:
			h.logger.Error("a subscriber is too slow, cutting it off", zap.String("stream", h.stream))
			delete(h.subscribers, ch)
			close(ch)
		}
	}
}
