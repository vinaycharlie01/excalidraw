// Chrome, Firefox and Safari messages respectively
const MODULE_LOAD_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

/** a part of the app that loads on demand failed to load */
export const isModuleLoadError = (error: unknown) =>
  error instanceof Error && MODULE_LOAD_ERROR.test(error.message);

/** waits before each retry of a lazy chunk that failed to load */
const RETRY_DELAYS = [500, 1500];

/**
 * Re-runs `load` while it fails to load a lazy chunk (e.g. a network blip).
 * Browsers no longer cache a failed dynamic import (Chrome 156+, Firefox,
 * Safari), so a retry fetches the chunk again. Older browsers fail every
 * retry straight away, and a chunk a deploy removed keeps failing: both end
 * up asking for a reload. Offline, we fail right away instead and retry once
 * the browser is back online.
 */
export const retryModuleLoad = async <T>(
  load: () => Promise<T>,
): Promise<T> => {
  for (const delay of RETRY_DELAYS) {
    try {
      return await load();
    } catch (error) {
      if (!isModuleLoadError(error) || !navigator.onLine) {
        throw error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return load();
};
