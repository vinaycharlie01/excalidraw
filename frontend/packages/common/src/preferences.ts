/**
 * Small things that the editor remembers, as JSON by their keys. That's until
 * the page closes, unless the host app keeps them.
 */
export interface Preferences {
  get(key: string): string | null | undefined;
  /** `null` removes it */
  set(key: string, value: string | null): unknown;
}

export const PREFERENCE_KEYS = {
  DESKTOP_UI_MODE: "excalidraw.desktopUIMode",
  // legacy naming (non)scheme
  MERMAID_TO_EXCALIDRAW: "mermaid-to-excalidraw",
  PUBLISH_LIBRARY: "publish-library-data",
  // TEMPORARY (see MinimapAnnouncementDot)
  MINIMAP_ANNOUNCEMENT_DISMISSED: "excalidraw-minimap-announcement-dismissed",
} as const;

type PreferenceKey = typeof PREFERENCE_KEYS[keyof typeof PREFERENCE_KEYS];

let preferences: Preferences = new Map<string, string | null>();

/** For the host app. To be called before the editor renders. */
export const providePreferences = (provided: Preferences) => {
  preferences = provided;
};

export const getPreference = <T>(key: PreferenceKey): T | null => {
  const value = preferences.get(key);
  return value ? JSON.parse(value) : null;
};

/** @param value `null` removes it */
export const setPreference = (key: PreferenceKey, value: unknown) => {
  preferences.set(key, value === null ? null : JSON.stringify(value));
};
