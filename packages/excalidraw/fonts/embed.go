// Package fonts holds the font files Excalidraw comes with. They stay here for
// as long as the TypeScript next to them needs them.
package fonts

import "embed"

// Files are the fonts, and faces.json, which says what each file is. The task
// "oracle" writes it.
//
//go:embed */*.woff2 faces.json
var Files embed.FS
