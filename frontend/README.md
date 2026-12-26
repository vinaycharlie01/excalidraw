# Frontend

A pnpm workspace. Run `pnpm install` here, or `task install` in the root.

| Folder | Holds |
| --- | --- |
| `excalidraw-app` | The web app, hexagonal like the backend |
| `packages` | The editor, a library that the app and others embed |
| `public` | Files that are served as they are |
| `scripts` | Builds, and the recordings the backend is compared with |
| `examples`, `dev-docs` | How to embed the editor, and its documentation |

## The app

Dependencies point inwards only. ESLint rejects the others.

| Folder | Holds | May import |
| --- | --- | --- |
| `domain` | Messages, rules, constants. Pure | domain |
| `ports` | What the app needs from outside, as interfaces | domain |
| `application` | Use cases: collaboration, share links, saving, encryption | domain, ports |
| `adapters/primary/ui` | The way in: React components | domain, ports, application |
| `adapters/secondary` | Ways out: the backend (`server.ts`, `socketio.ts`, `ai.ts`), the browser's storage, AI, Sentry | domain, ports |
| `composition.ts` | Picks the adapters, from `.env.*` | everything |

`Collab` in `application` is a React component, since the editor's hooks and state need one, though it shows no more than an error.

A new service goes: interface in `ports/index.ts` → adapter in `adapters/secondary` → a line in `composition.ts`.

## The editor

`packages` keeps the layers it has upstream, each importing only those before it: `math` and `common`, `element`, `excalidraw`. It has no server or database to put behind a port, and keeping its shape lets upstream's changes be merged.
