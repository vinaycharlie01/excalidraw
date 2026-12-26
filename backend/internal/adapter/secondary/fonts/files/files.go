// Package files holds the font files the web app comes with. They are copies of
// those in frontend/packages/excalidraw/fonts, which "task fonts" updates.
package files

import "embed"

// Files are the fonts, and faces.json, which says what each file is. The task
// "oracle" writes it.
//
//go:embed */*.woff2 faces.json
var Files embed.FS
