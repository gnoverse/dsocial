package moderation

import (
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestNormalizeWord(t *testing.T) {
	long := strings.Repeat("a", 51)
	tests := []struct {
		in, want string
		fail     bool
	}{
		{in: "  Spam ", want: "spam"},
		{in: "Two Words", want: "two words"},
		{in: "", fail: true},
		{in: "   ", fail: true},
		{in: long, fail: true},
		{in: strings.Repeat("a", 50), want: strings.Repeat("a", 50)},
		{in: "Ünïcode", want: "ünïcode"},
	}
	for _, tc := range tests {
		got, err := NormalizeWord(tc.in)
		if tc.fail {
			uassert.Error(t, err, tc.in)
			continue
		}
		uassert.NoError(t, err, tc.in)
		uassert.Equal(t, tc.want, got)
	}
}
