module github.com/vinaycharlie01/excalidraw

go 1.27.0

// The TypeScript original stays in the tree as the parity oracle until every
// package is ported; keep the go tool out of its dependencies.
ignore (
	./dev-docs
	./examples
	./excalidraw-app
	./node_modules
	./packages
)

require (
	github.com/andybalholm/brotli v1.3.0
	github.com/coder/websocket v1.8.17
	github.com/go-text/typesetting v0.3.5
	github.com/jackc/pgx/v5 v5.14.0
	github.com/pressly/goose/v3 v3.30.2
	golang.org/x/text v0.45.0
)

require (
	github.com/jackc/pgpassfile v1.0.0 // indirect
	github.com/jackc/pgservicefile v0.0.0-20240606120523-5a60cdf6a761 // indirect
	github.com/jackc/puddle/v2 v2.2.4 // indirect
	github.com/mfridman/interpolate v0.2.0 // indirect
	go.uber.org/multierr v1.11.0 // indirect
	golang.org/x/image v0.23.0 // indirect
	golang.org/x/sync v0.25.0 // indirect
)
