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
	golang.org/x/text v0.45.0
)

require golang.org/x/image v0.23.0 // indirect
