/**
 * Paths, besides `/`, that the app is served on.
 *
 * Adding a path here lets the service worker serve the cached app for it
 * (see `navigateFallbackAllowlist` in vite.config.mts). The host must serve
 * the app for it too, or the path is a 404: add it to
 * backend/internal/adapter/primary/web/app.go (tests/appRoutes.test.ts checks
 * it).
 */
export const APP_ROUTES = {
  excalidrawPlusExport: "/excalidraw-plus-export",
} as const;
