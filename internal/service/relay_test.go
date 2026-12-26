package service

import (
	"encoding/json"
	"fmt"
	"slices"
	"testing"

	"github.com/vinaycharlie01/excalidraw/internal/port"
)

type fakePeer struct {
	id  string
	got []string
}

func (p *fakePeer) ID() string { return p.id }

func (p *fakePeer) Send(event string, args ...any) {
	for _, a := range args {
		s, err := json.Marshal(a)
		if err != nil {
			panic(err)
		}
		event += " " + string(s)
	}
	p.got = append(p.got, event)
}

func (p *fakePeer) SendVolatile(event string, args ...any) { p.Send(event+"?", args...) }

func (p *fakePeer) expect(t *testing.T, want ...string) {
	t.Helper()
	if !slices.Equal(p.got, want) {
		t.Errorf("%s got %q, want %q", p.id, p.got, want)
	}
	p.got = nil
}

// room has a and b, which read the compact format, and c, which doesn't.
func room(t *testing.T) (r *Relay, a, b, c *fakePeer) {
	t.Helper()
	r = NewRelay()
	a, b, c = &fakePeer{id: "a"}, &fakePeer{id: "b"}, &fakePeer{id: "c"}
	for _, p := range []*fakePeer{a, b, c} {
		r.Connect(p)
		p.expect(t, `init-room {"protocol":2}`)
	}
	r.Join(a, "room", port.FormatCompact)
	a.expect(t, "first-in-room", `room-user-change ["a"] {"legacy":[]}`)
	r.Join(b, "room", port.FormatCompact)
	a.expect(t, `new-user "b" 2`, `room-user-change ["a","b"] {"legacy":[]}`)
	b.expect(t, `room-user-change ["a","b"] {"legacy":[]}`)
	r.Join(c, "room", port.FormatFirst)
	for _, p := range []*fakePeer{a, b} {
		p.expect(t, `new-user "c" 1`, `room-user-change ["a","b","c"] {"legacy":["c"]}`)
	}
	c.expect(t, `room-user-change ["a","b","c"] {"legacy":["c"]}`)
	return r, a, b, c
}

func TestBroadcast(t *testing.T) {
	outsider := &fakePeer{id: "x"}
	for i, c := range []struct {
		from     int // of a, b, c and the outsider
		to       string
		format   port.MessageFormat
		volatile bool
		want     [3]bool
	}{
		{0, "room", port.FormatCompact, false, [3]bool{false, true, false}},
		{0, "room", port.FormatCompact, true, [3]bool{false, true, false}},
		{0, "room", port.FormatFirst, false, [3]bool{false, false, true}}, // a copy
		{2, "room", port.FormatFirst, false, [3]bool{true, true, false}},
		{3, "room", port.FormatFirst, false, [3]bool{true, true, true}}, // about to come back
		{0, "b", port.FormatCompact, false, [3]bool{false, true, false}},
		{0, "b", port.FormatFirst, false, [3]bool{false, true, false}},
		{0, "c", port.FormatFirst, false, [3]bool{false, false, true}},
		{0, "c", port.FormatCompact, false, [3]bool{}},
		{0, "elsewhere", port.FormatFirst, false, [3]bool{}},
	} {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			r, a, b, legacy := room(t)
			r.Connect(outsider)
			peers := []*fakePeer{a, b, legacy, outsider}
			r.Broadcast(peers[c.from], port.Message{To: c.to, Format: c.format, Volatile: c.volatile, Content: []any{1}})
			event := "client-broadcast"
			if c.format == port.FormatCompact {
				event += "-v2"
			}
			if c.volatile {
				event += "?"
			}
			for i, want := range c.want {
				if want {
					peers[i].expect(t, event+" 1")
				} else {
					peers[i].expect(t)
				}
			}
		})
	}
}

func TestFollow(t *testing.T) {
	r, a, b, c := room(t)
	view := port.Message{To: "follow@a", Format: port.FormatFirst, Content: []any{1}}
	r.Follow(b, "a", true)
	r.Follow(b, "a", true)
	a.expect(t, `user-follow-room-change ["b"]`, `user-follow-room-change ["b"]`)
	r.Broadcast(a, view)
	b.expect(t, "client-broadcast 1")
	c.expect(t)
	r.Broadcast(c, view) // not c's followers
	b.expect(t)
	r.Follow(c, "a", true)
	a.expect(t, `user-follow-room-change ["b","c"]`)
	r.Follow(b, "a", false)
	a.expect(t, `user-follow-room-change ["c"]`)
	r.Disconnect(c)
	a.expect(t, `room-user-change ["a","b"] {"legacy":[]}`, `user-follow-room-change []`)
	r.Follow(b, "a", true)
	r.Disconnect(a)
	r.Follow(b, "a", false) // is gone
	r.Disconnect(b)
	if len(r.peers) != 0 || len(r.rooms) != 0 {
		t.Errorf("left over: %v %v", r.peers, r.rooms)
	}
}
