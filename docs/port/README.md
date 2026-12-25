# Go port

Excalidraw's TypeScript is being ported to Go, one package at a time, from the innermost outwards. The TypeScript stays in the tree as the reference until the port of everything that depends on it is finished.

## Architecture

Hexagonal; dependencies point inwards only.

| Package | Holds | May import |
| --- | --- | --- |
| `internal/domain/*` | Geometry, sketching, elements. Pure: no I/O, no context | domain |
| `internal/port` | Incoming and outgoing interfaces | domain |
| `internal/service` | Use cases | domain, port |
| `internal/adapter/*` | HTTP, files, collaboration, storage, browser | port, domain |
| `cmd/*` | Composition roots | everything |

Only `internal/domain` exists so far.

## Parity

`task oracle` runs the original TypeScript in Chromium and records its results in `internal/domain/*/testdata/parity.json`. `task test` replays them and compares every number to the last bit.

- **Chromium is the reference, not Node.** Node 22 and Chromium return different last bits for `sin`, `cos`, `tan`, `atan2`, `asin` and `**`, and drawings are made in browsers.
- **Chromium's trigonometry returns the nearest float64**, so `jsnum` computes the correctly rounded result instead of copying an algorithm.
- **Known difference:** Chromium's `x ** 3` is one unit off for about one input in a thousand. The port returns the nearest float64. The geometry functions that cube a number are therefore compared with a tolerance of four units in the last place; they are listed in `geom_test.go`.
- Go evaluates constant expressions such as `math.Pi / 180` exactly, and may fuse `a*b + c` on arm64. Both change last bits: keep such expressions in variables, and wrap products in `float64(...)`.

Deliberate differences from the original, all on input it hangs or crashes on:

- `rough.SVGPath` returns an error for a number after a closed path (`M0 0Z5`), where the original loops forever.
- `rough` stops a hachure whose coordinates are too large for the scan to advance.
- `geom.PointsOnBezier` returns for non-finite points, where the original overflows its stack.

## Status

Sizes are lines of TypeScript without tests.

| Original | Lines | Port | Status |
| --- | --: | --- | --- |
| `packages/math` | 2,617 | `internal/domain/geom`, `jsnum` | done |
| `packages/fractional-indexing` | 322 | `internal/domain/fracindex` | done |
| `packages/laser-pointer` | 529 | `internal/domain/laser` | done |
| `packages/sloppy` | 2,973 | `internal/domain/rough` | shapes done; canvas and SVG output open |
| `packages/common` | 4,197 | `internal/domain/color` | colors done; the rest open |
| `packages/element` | 38,139 | `internal/domain/element`, `freehand` | shapes, arrowheads, bounds, paths and sticky-note outlines done; the rest open |
| `packages/history` | 3,660 |  | open |
| `packages/utils` | 20 |  | open |
| `packages/excalidraw` | 109,758 |  | open |
| `excalidraw-app` | 7,841 |  | open |
