package web

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/vinaycharlie01/excalidraw/internal/adapter/secondary/disk"
	"github.com/vinaycharlie01/excalidraw/internal/port"
	"github.com/vinaycharlie01/excalidraw/internal/service"
)

type fakeExporter struct{ got port.ExportRequest }

func (f *fakeExporter) SVG(_ context.Context, _ []byte, r port.ExportRequest) (string, error) {
	f.got = r
	return "<svg/>", nil
}

type client struct {
	t *testing.T
	h http.Handler
}

func (c client) do(method, url, body string, headers ...string) *httptest.ResponseRecorder {
	r := httptest.NewRequestWithContext(c.t.Context(), method, url, strings.NewReader(body))
	for i := 0; i < len(headers); i += 2 {
		r.Header.Set(headers[i], headers[i+1])
	}
	w := httptest.NewRecorder()
	c.h.ServeHTTP(w, r)
	return w
}

func (c client) expect(status int, w *httptest.ResponseRecorder, body string) {
	c.t.Helper()
	if w.Code != status || body != "" && !strings.Contains(w.Body.String(), body) {
		c.t.Errorf("answer %d %.200q, want %d %q", w.Code, w.Body, status, body)
	}
}

func newClient(t *testing.T) (client, *fakeExporter) {
	t.Helper()
	blobs, err := disk.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = blobs.Close() })
	x := &fakeExporter{}
	return client{t, New(Config{
		Storage: service.NewStorage(blobs), Exporter: x, Relay: http.NotFoundHandler(),
		App: fstest.MapFS{
			"index.html":    {Data: []byte("the app")},
			"assets/a.js":   {Data: []byte("script")},
			"fonts/f.woff2": {Data: []byte("font")},
		},
		Origins: []string{"http://friend.test"},
		Log:     slog.New(slog.DiscardHandler),
	})}, x
}

func TestShare(t *testing.T) {
	c, _ := newClient(t)
	w := c.do("POST", "/api/v2/post/", "drawing")
	c.expect(200, w, `{"id":"`)
	id := strings.Split(w.Body.String(), `"`)[3]
	c.expect(200, c.do("GET", "/api/v2/"+id, ""), "drawing")
	c.expect(404, c.do("GET", "/api/v2/none", ""), "NotFoundError")
	c.expect(404, c.do("GET", "/api/v2/..%2f..%2fetc", ""), "NotFoundError")
	c.expect(400, c.do("POST", "/api/v2/post/", ""), "BadRequestError")
	c.expect(413, c.do("POST", "/api/v2/post/", strings.Repeat("x", maxDrawing+1)), "RequestTooLargeError")
}

func TestScene(t *testing.T) {
	c, _ := newClient(t)
	const url = "/api/v1/rooms/a_B-1/scene"
	c.expect(404, c.do("GET", url, ""), "")
	c.expect(400, c.do("PUT", url, "1"), "If-Match")
	c.expect(412, c.do("PUT", url, "1", "If-Match", `"old"`), "")
	c.expect(204, c.do("PUT", url, "1", "If-None-Match", "*"), "")
	c.expect(412, c.do("PUT", url, "2", "If-None-Match", "*"), "")
	w := c.do("GET", url, "")
	c.expect(200, w, "1")
	version := w.Header().Get("ETag")
	c.expect(204, c.do("PUT", url, "2", "If-Match", version), "")
	c.expect(412, c.do("PUT", url, "3", "If-Match", version), "ConflictError")
	c.expect(200, c.do("GET", url, ""), "2")
}

func TestFiles(t *testing.T) {
	c, _ := newClient(t)
	for _, url := range []string{"/api/v1/files/rooms/r/f", "/api/v1/files/shareLinks/s/f"} {
		c.expect(404, c.do("GET", url, ""), "")
		c.expect(204, c.do("PUT", url, url), "")
		c.expect(200, c.do("GET", url, ""), url)
	}
	c.expect(204, c.do("PUT", "/api/v1/files/rooms/r/f", strings.Repeat("x", maxFile)), "")
	c.expect(413, c.do("PUT", "/api/v1/files/rooms/r/f", strings.Repeat("x", maxFile+1)), "")
	c.expect(404, c.do("PUT", "/api/v1/files/others/r/f", "x"), "")
	c.expect(404, c.do("PUT", "/api/v1/files/rooms/r/f.txt", "x"), "")
}

func TestExport(t *testing.T) {
	c, x := newClient(t)
	w := c.do("POST", "/api/v1/export/svg?dark=true&scale=2&padding=0&frame=f", "{}")
	c.expect(200, w, "<svg/>")
	if !strings.HasPrefix(w.Header().Get("Content-Security-Policy"), "sandbox;") {
		t.Error("the image can act as a page")
	}
	if !x.got.Dark || x.got.Scale != 2 || x.got.Padding == nil || *x.got.Padding != 0 || x.got.Frame != "f" {
		t.Errorf("request %+v", x.got)
	}
	for _, q := range []string{"dark=x", "scale=NaN", "width=-1", "side=1e9"} {
		c.expect(400, c.do("POST", "/api/v1/export/svg?"+q, "{}"), "must be")
	}
}

func TestApp(t *testing.T) {
	c, _ := newClient(t)
	for url, want := range map[string]string{
		"/": "the app", "/index.html": "the app", "/excalidraw-plus-export": "the app", "/assets/a.js": "script", "/fonts/f.woff2": "font",
	} {
		w := c.do("GET", url, "")
		c.expect(200, w, want)
		cache := "no-cache"
		if want == "font" {
			cache = forever
		}
		if got := w.Header().Get("Cache-Control"); got != cache {
			t.Errorf("%s is cached %q, want %q", url, got, cache)
		}
	}
	for _, url := range []string{"/assets", "/assets/", "/none", "/api/none"} {
		c.expect(404, c.do("GET", url, ""), "")
	}
}

func TestMethods(t *testing.T) {
	c, _ := newClient(t)
	c.expect(405, c.do("POST", "/", "x"), "")
	c.expect(200, c.do("HEAD", "/", ""), "")
}

func TestOrigins(t *testing.T) {
	c, _ := newClient(t)
	for origin, want := range map[string]string{"http://friend.test": "http://friend.test", "http://other.test": ""} {
		if got := c.do("GET", "/healthz", "", "Origin", origin).Header().Get("Access-Control-Allow-Origin"); got != want {
			t.Errorf("%s is told %q", origin, got)
		}
	}
	c.expect(204, c.do("OPTIONS", "/api/v1/rooms/r/scene", "", "Origin", "http://friend.test", "Access-Control-Request-Method", "PUT"), "")
}
