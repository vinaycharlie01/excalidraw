# Frontend

A pnpm workspace. Run `pnpm install` here, or `task install` in the root.

| Folder | Holds |
| --- | --- |
| `excalidraw-app` | The web app, hexagonal like the backend |
| `packages` | The editor, a library that the app and others embed |
| `public` | Files that are served as they are |
| `scripts` | The fonts and packages of the editor, and the recordings the backend is compared with |

## The app

Dependencies point inwards only. ESLint rejects the others.

| Folder | Holds | May import |
| --- | --- | --- |
| `domain` | Messages, rules, constants. Pure | domain |
| `ports` | What the app needs from outside, as interfaces | domain |
| `application` | Use cases: collaboration, share links, saving, encryption | domain, ports |
| `adapters/primary/ui` | The way in: React components | domain, ports, application |
| `adapters/secondary` | Ways out, all to the backend: `workspace.ts`, `server.ts`, `socketio.ts`, `ai.ts` | domain, ports |
| `composition.ts` | Picks the adapters, from `.env.*` | everything |

`Collab` in `application` is a React component, since the editor's hooks and state need one, though it shows no more than an error.

A new service goes: interface in `ports/index.ts` → adapter in `adapters/secondary` → a line in `composition.ts`.

### Nothing is stored in the browser

The drawing, its images, the library, chats and settings go to the backend through the port `workspace`, and `application/Autosave.ts` decides when. ESLint rejects `localStorage`, `sessionStorage` and `indexedDB`. The browser only holds a cookie with the id of its workspace, which scripts can't read.

### Light to load

- Dialogs are only downloaded when they're first opened. Wrap a new one in `lazyDialog()`.
- So is the font for Chinese, Japanese and Korean. Its list of files loads after the start.
- `scripts/brotli-vite-plugin.mjs` compresses the build with Brotli, and the backend sends those files. Browsers only accept Brotli over HTTPS or from `localhost`, and get gzip elsewhere.

## The editor

`packages` keeps the layers it has upstream, each importing only those before it: `math` and `common`, `element`, `excalidraw`. It has no server or database to put behind a port, and keeping its shape lets upstream's changes be merged. It asks for small preferences with `getEditorStorage()`, which the app connects to the workspace; without that they last until the page closes.
