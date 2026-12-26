package web

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

// appRoutes are the addresses besides "/" that show the app. They are the
// APP_ROUTES of frontend/excalidraw-app/app_routes.ts.
var appRoutes = map[string]bool{"/excalidraw-plus-export": true}

// app serves the built React app with the caching each file allows.
func app(files fs.FS) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name == "" || appRoutes[r.URL.Path] {
			name = "index.html"
		}
		if info, err := fs.Stat(files, name); err != nil || info.IsDir() {
			http.NotFound(w, r)
			return
		}
		cache := "no-cache" // ask every time whether it changed
		if strings.HasSuffix(name, ".woff2") {
			cache = forever
		}
		w.Header().Set("Cache-Control", cache)
		if name == "index.html" {
			// ServeFileFS would redirect to the folder
			page, err := fs.ReadFile(files, name)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write(page) //nolint:gosec // the built app, not input
			return
		}
		if strings.HasSuffix(name, ".webmanifest") {
			w.Header().Set("Content-Type", "application/manifest+json")
		}
		http.ServeFileFS(w, r, files, name) //nolint:gosec // cleaned above, and fs.FS refuses to leave its root
	})
}
