# Go port

Excalidraw's TypeScript is being ported to Go, one package at a time, from the innermost outwards. The TypeScript stays in the tree as the reference until the port of everything that depends on it is finished.

## Architecture

Hexagonal; dependencies point inwards only.

| Package | Holds | May import |
| --- | --- | --- |
| `internal/domain/*` | Geometry, sketching, elements. Pure: no I/O, no context | domain |
| `internal/port` | Incoming and outgoing interfaces | domain |
| `internal/service` | Use cases | domain, port |
| `internal/adapter/primary/*` | Ways in: the command line so far | port, domain |
| `internal/adapter/secondary/*` | Ways out: the fonts so far | port, domain |
| `cmd/*` | Composition roots | everything |

## What works

`task build` makes `bin/excalidraw`, which turns a drawing into an SVG image without a browser:

```sh
bin/excalidraw export -o drawing.svg drawing.excalidraw
bin/excalidraw export -dark -scale 2 - < drawing.excalidraw > drawing.svg
```

There is no editor yet.

## Parity

`task oracle` runs the original TypeScript in Chromium and records its results in `internal/domain/*/testdata/parity.json`. `task test` replays them and compares every number to the last bit. For `export`, 300 random drawings are exported with random settings, and the SVG files must be the same character for character.

Text is measured with the fonts of `packages/excalidraw/fonts`. The oracle records widths in `internal/adapter/secondary/fonts/testdata/widths.json`; the port agrees to one part in a million.

- **Chromium is the reference, not Node.** Node 22 and Chromium return different last bits for `sin`, `cos`, `tan`, `atan2`, `asin` and `**`, and drawings are made in browsers.
- **Chromium's trigonometry returns the nearest float64**, so `jsnum` computes the correctly rounded result instead of copying an algorithm.
- **Known difference:** Chromium's `x ** 3` is one unit off for about one input in a thousand. The port returns the nearest float64. The geometry functions that cube a number are therefore compared with a tolerance of four units in the last place; they are listed in `geom_test.go`.
- Go evaluates constant expressions such as `math.Pi / 180` exactly, and may fuse `a*b + c` on arm64. Both change last bits: keep such expressions in variables, and wrap products in `float64(...)`.

Deliberate differences from the original, on input it hangs, crashes or gives up on:

- `rough.SVGPath` returns an error for a number after a closed path (`M0 0Z5`), where the original loops forever.
- `rough` stops a hachure whose coordinates are too large for the scan to advance.
- `geom.PointsOnBezier` returns for non-finite points, where the original overflows its stack.
- A line, stroke or frame without a position or size counts as 0 there. The original writes `NaN` as the size of the image, which shows nothing.

Other deliberate differences:

- `text` remembers the width of whole characters. The original does by their first UTF-16 unit, so that it takes the width of one emoji for others.
- `fonts` puts whole font files into an image, where the original puts in only the characters that are used. Images look the same but are larger.
- Characters that none of the fonts have are measured in Liberation Sans, or as a square. The original asks the system for a font, so its result depends on the computer.

Not in the SVG export yet: web pages in `iframe`s, and the drawing itself as metadata (`exportEmbedScene`). Metadata of fonts that the host app registers is not supported either.

## Status

Sizes are lines of TypeScript without tests.

| Original | Lines | Port | Status |
| --- | --: | --- | --- |
| `packages/math` | 2,617 | `internal/domain/geom`, `jsnum` | done |
| `packages/fractional-indexing` | 322 | `internal/domain/fracindex` | done |
| `packages/laser-pointer` | 529 | `internal/domain/laser` | done |
| `packages/sloppy` | 2,973 | `internal/domain/rough` | shapes done; canvas and SVG output open |
| `packages/common` | 4,197 | `internal/domain/color`, `font`, `link` | colors, font metrics and links done; the rest open |
| `packages/element` | 38,139 | `internal/domain/element`, `freehand`, `text` | shapes, arrowheads, bounds, paths, sticky-note outlines, text measuring and wrapping done; the rest open |
| `packages/history` | 3,660 |  | open |
| `packages/utils` | 20 |  | open |
| `packages/excalidraw` | 109,758 | `internal/domain/drawing`, `export`, `internal/adapter/secondary/fonts` | reading files and SVG export done, except as noted above; the rest, including the editor, open |
| `excalidraw-app` | 7,841 |  | open |
