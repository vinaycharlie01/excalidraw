# CLAUDE.md

Excalidraw with a Go backend. Both halves are hexagonal: dependencies point inwards, and adapters are only wired in the composition roots.

| Folder                     | Holds                                                                                                  | Read first           |
| -------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------- |
| `backend/`                 | Go module: `internal/{domain,port,service,adapter}`, wired in `cmd/*`                                  | `backend/README.md`  |
| `frontend/excalidraw-app/` | The web app: `domain`, `ports`, `application`, `adapters`, wired in `composition.ts`                   | `frontend/README.md` |
| `frontend/packages/`       | The editor library, layered as upstream: `common`, `math`, `element`, `history`, `utils`, `excalidraw` | `frontend/AGENTS.md` |

## Commands

`task` in the root lists all of them.

```bash
task check                  # everything a change must pass
task lint test-race         # backend only
task lint-app test-app      # frontend only
cd frontend && pnpm fix     # formatting and lint of the frontend
cd frontend && pnpm test:update  # its tests, with snapshot updates; run before committing
```

## Conventions

- Services (HTTP, sockets, databases, the browser's storage) are used by secondary adapters only. ESLint enforces it in the app.
- Go tests are table-driven and use the standard library. SQL goes in `queries/*.sql` for sqlc, and table changes in a new migration.
- A route of the app is in `frontend/excalidraw-app/domain/routes.ts` and in `backend/internal/adapter/primary/web/app.go`.
- After changing fonts run `task fonts`; after changing drawing code in `frontend/packages` run `task oracle`.

### Packages

- pnpm workspace. Packages depend on each other via `workspace:*` and resolve to their sources through the `excalidraw-source` export condition (enabled in tsconfig, Vite, Vitest and the esbuild scripts); `publishConfig.exports` holds the published dist exports.
- A package can't import itself by name: use relative imports inside a package.
- esbuild builds the packages, Vite the app.
