# Backend

The editor and the web app stay in TypeScript and React. What runs outside of the browser is Go:

- `excalidraw-server` serves the web app, and is its only backend: for share links, rooms, images, live collaboration, shape libraries and AI. It takes the place of Firebase, `json.excalidraw.com`, `excalidraw-room`, `libraries.excalidraw.com`, `oss-ai.excalidraw.com` and nginx.
- `excalidraw` turns drawings into SVG images on the command line, and the server does so over HTTP.

## Run it

From the root of the repository:

```sh
task serve        # build everything, then http://localhost:3002
task dev-server   # or, for development: the backend,
task dev-app      # and the app with live reload on http://localhost:3001
```

Or in a container, with `docker-compose.yml` in the root. `bin/excalidraw-server -h` lists the options. Browsers only encrypt on `https://` and `localhost`, so put a proxy with a certificate in front of the server to use it from other computers.

The web app expects the server on its own address, and in development on port 3002. The addresses are in `../frontend/.env.*`.

## HTTP interface

Drawings and images are encrypted in the browser, except for the export, libraries and what is sent to the AI. The key is only in the link, after `#`, which browsers don't send.

| Request                                                    | Does                                                                                                                                                                               |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v2/post/`                                       | Stores a shared drawing; answers `{"id": …}`                                                                                                                                       |
| `GET /api/v2/{id}`                                         | Returns it                                                                                                                                                                         |
| `GET /api/v1/rooms/{room}/scene`                           | Returns the drawing of a room, with its version as `ETag`                                                                                                                          |
| `PUT /api/v1/rooms/{room}/scene`                           | Replaces it. Needs `If-Match` with the version, or `If-None-Match: *` for a new room; answers 412 if someone else was faster                                                       |
| `GET`, `PUT /api/v1/files/{rooms,shareLinks}/{owner}/{id}` | An image of a room or a shared drawing                                                                                                                                             |
| `POST /api/v1/export/svg`                                  | Turns the `.excalidraw` file in the body into an image. Options: `dark`, `transparent`, `background`, `frame`, `noFonts`, `padding`, `scale`, `width`, `height`, `side`, `maxSide` |
| `GET /libraries`, `/libraries/{id}`                        | Pages with the approved libraries, or with one of them                                                                                                                             |
| `GET /libraries/{id}/{file,preview}`                       | Its shapes, and a picture of them                                                                                                                                                  |
| `POST /api/v1/libraries/submit`                            | Submits a library, as a form; answers `{"url": …}` with its page                                                                                                                   |
| `POST /api/v1/ai/text-to-diagram/chat-streaming`           | Continues a conversation, `{"messages": [{"role", "content"}]}`, with Mermaid code                                                                                                 |
| `POST /api/v1/ai/diagram-to-code/generate-streaming`       | Turns a wireframe, `{"image", "texts", "theme"}`, into an HTML page                                                                                                                |
| `/socket.io/`                                              | Live collaboration, over WebSocket                                                                                                                                                 |
| `GET /healthz`                                             | Answers `ok`                                                                                                                                                                       |

The AI answers with server-sent events while it writes.

Whoever knows the id of a room can write to it. There are no accounts and no limit on how much is stored, so don't open the server to the internet without a proxy that limits requests.

All members of a room must be on the same server.

## Storage

|                       | Where                                    | For                                           |
| --------------------- | ---------------------------------------- | --------------------------------------------- |
| Default               | Files under `-data`, for one server only | Trying it out, a small server                 |
| `DATABASE_URL` is set | PostgreSQL                               | Everything else; several servers can share it |

```sh
DATABASE_URL='postgres://user:password@host/database' task serve
```

`docker-compose.yml` in the root starts the server with a database. The server makes and updates its tables when it starts. Data isn't moved from files to the database.

The SQL is in `internal/adapter/secondary/postgres`. Tables are in `migrations`, which [goose](https://github.com/pressly/goose) applies, and queries in `queries`, from which [sqlc](https://sqlc.dev) generates the package `db`. To change a table, add a migration and run `task generate`.

## Shape libraries

A library that is published in the app waits for approval. The server logs its id, and its page is only found by those who have the link. With the same `DATABASE_URL` or `-data` as the server, which can keep running:

```sh
bin/excalidraw-server -approve-library <id>   # show it to everyone
bin/excalidraw-server -remove-library <id>
```

The collection starts empty. Links from `libraries.excalidraw.com` still work.

## AI features

"Text to diagram" and "Wireframe to code" use Claude, and are off until the server gets the key of an Anthropic account:

```sh
ANTHROPIC_API_KEY=… task serve
```

The account pays for what everyone on the server asks. An address can make 100 requests a day; `-ai-limit` changes that. The count is kept in memory, by each server. Behind a proxy all users share the address of the proxy, so raise the limit and let the proxy count.

## Not replaced

Excalidraw+ is a separate product, and the app only links to it. "Export to Excalidraw+" is gone, since it needs Excalidraw's own Firebase. The CDN and analytics addresses in `index.html` are as before.

## Architecture

Hexagonal; dependencies point inwards only.

| Package                        | Holds                                                                           | May import   |
| ------------------------------ | ------------------------------------------------------------------------------- | ------------ |
| `internal/domain/*`            | Geometry, sketching, elements. Pure: no I/O, no context                         | domain       |
| `internal/port`                | Incoming and outgoing interfaces                                                | domain       |
| `internal/service`             | Use cases                                                                       | domain, port |
| `internal/adapter/primary/*`   | Ways in: command line (`cli`), HTTP (`web`), collaboration (`socketio`)         | port, domain |
| `internal/adapter/secondary/*` | Ways out: fonts (`fonts`), files (`disk`), database (`postgres`), AI (`claude`) | port, domain |
| `cmd/*`                        | Composition roots                                                               | everything   |

## Export from the command line

```sh
bin/excalidraw export -o drawing.svg drawing.excalidraw
bin/excalidraw export -dark -scale 2 - < drawing.excalidraw > drawing.svg
```

## Parity

`task oracle` runs the original TypeScript in Chromium and records its results in `internal/domain/*/testdata/parity.json`. `task test` replays them and compares every number to the last bit. For `export`, 300 random drawings are exported with random settings, and the SVG files must be the same character for character.

Text is measured with the fonts in `internal/adapter/secondary/fonts/files`. They are copies of those in `../frontend/packages/excalidraw/fonts`, made by `task fonts`; a test compares them. The oracle records widths in `internal/adapter/secondary/fonts/testdata/widths.json`; the port agrees to one part in a million.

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

## What is ported

Only what the backend needs from `../frontend`: `packages/math`, `fractional-indexing`, `laser-pointer`, the shapes of `sloppy`, and the parts of `common`, `element` and `excalidraw` that read a file and draw it. The rest runs in the browser and stays in TypeScript.
