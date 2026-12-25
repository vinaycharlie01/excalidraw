module github.com/vinaycharlie01/excalidraw

go 1.27.0

// The TypeScript original stays in the tree as the parity oracle until every
// package is ported; keep the go tool out of its dependencies.
ignore (
	./node_modules
	./packages
	./excalidraw-app
	./examples
	./dev-docs
)
