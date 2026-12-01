package main

import (
	"sync"

	"go.uber.org/zap"
)

// How many replies a subscriber may lag behind before it misses some.
const subscriberBuffer = 100

// replyHub sends each new reply to every StreamPostReply subscriber.
type replyHub struct {
	logger *zap.Logger

	mu          sync.Mutex
	subscribers map[chan *postReply]struct{}
}

func newReplyHub(logger *zap.Logger) *replyHub {
	return &replyHub{logger: logger, subscribers: make(map[chan *postReply]struct{})}
}

// subscribe returns the channel of the new replies, and the function to call when done.
func (h *replyHub) subscribe() (<-chan *postReply, func()) {
	ch := make(chan *postReply, subscriberBuffer)
	h.mu.Lock()
	h.subscribers[ch] = struct{}{}
	h.mu.Unlock()

	return ch, func() {
		h.mu.Lock()
		delete(h.subscribers, ch)
		h.mu.Unlock()
	}
}

// publish never blocks: a subscriber which is too slow misses the reply.
func (h *replyHub) publish(reply *postReply) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch := range h.subscribers {
		select {
		case ch <- reply:
		default:
			h.logger.Error("a StreamPostReply subscriber is too slow, dropping a reply", zap.String("newPostID", reply.NewPostID))
		}
	}
}
