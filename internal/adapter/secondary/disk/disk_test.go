package disk

import (
	"errors"
	"strconv"
	"sync"
	"testing"

	"github.com/vinaycharlie01/excalidraw/internal/port"
)

func open(t *testing.T, folder string) *Blobs {
	t.Helper()
	b, err := Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = b.Close() })
	return b
}

func TestBlobs(t *testing.T) {
	folder := t.TempDir()
	b := open(t, folder)
	if _, err := b.Get(t.Context(), "a/b"); !errors.Is(err, port.ErrNotFound) {
		t.Errorf("error %v, want ErrNotFound", err)
	}
	for _, want := range []string{"first", "second"} {
		if err := b.Put(t.Context(), "a/b", []byte(want)); err != nil {
			t.Fatal(err)
		}
		got, err := open(t, folder).Get(t.Context(), "a/b")
		if err != nil || string(got) != want {
			t.Errorf("got %q, %v, want %q", got, err, want)
		}
	}
	if err := b.Put(t.Context(), "../out", nil); err == nil {
		t.Error("wrote outside of the folder")
	}
}

func TestUpdate(t *testing.T) {
	b := open(t, t.TempDir())
	const times = 50
	var wg sync.WaitGroup
	for range times {
		wg.Go(func() {
			err := b.Update(t.Context(), "count", func(old []byte) ([]byte, error) {
				n, _ := strconv.Atoi(string(old)) // nothing yet is 0
				return []byte(strconv.Itoa(n + 1)), nil
			})
			if err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	if got, err := b.Get(t.Context(), "count"); err != nil || string(got) != strconv.Itoa(times) {
		t.Errorf("count %s, %v", got, err)
	}
	refused := errors.New("refused")
	if err := b.Update(t.Context(), "count", func([]byte) ([]byte, error) { return nil, refused }); !errors.Is(err, refused) {
		t.Errorf("error %v", err)
	}
}
