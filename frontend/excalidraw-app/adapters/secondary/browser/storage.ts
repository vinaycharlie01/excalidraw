/**
 * What is kept in the browser: the drawing and the settings in localStorage,
 * images, the library and chats in IndexedDB.
 */
import {
  clearAppStateForLocalStorage,
  getDefaultAppState,
} from "@excalidraw/excalidraw/appState";
import {
  createStore,
  del,
  entries,
  get,
  getMany,
  set,
  setMany,
} from "idb-keyval";

import type { SavedChats } from "@excalidraw/excalidraw/components/TTDDialog/types";
import type { LibraryPersistedData } from "@excalidraw/excalidraw/data/library";
import type { ImportedDataState } from "@excalidraw/excalidraw/data/types";
import type {
  ExcalidrawElement,
  FileId,
  Theme,
} from "@excalidraw/element/types";
import type { AppState, BinaryFileData } from "@excalidraw/excalidraw/types";

import { languageDetector } from "./languageDetector";

import type { BrowserStorage, SharedState } from "../../../ports";

// the names are those of excalidraw.com: changing one loses what users have
const KEYS = {
  ELEMENTS: "excalidraw",
  APP_STATE: "excalidraw-state",
  COLLAB: "excalidraw-collab",
  THEME: "excalidraw-theme",
  DEBUG: "excalidraw-debug",
  // the library was in localStorage once
  LEGACY_LIBRARY: "excalidraw-library",
} as const;

const VERSION_KEYS = {
  drawing: "version-dataState",
  files: "version-files",
} as const;

const filesStore = createStore("files-db", "files-store");
const libraryStore = createStore(
  "excalidraw-library-db",
  "excalidraw-library-store",
);
const chatsStore = createStore(
  "excalidraw-ttd-chats-db",
  "excalidraw-ttd-chats-store",
);

/** What `read` returns, or `fallback` when the storage can't be accessed. */
const attempt = <T>(read: () => T, fallback: T): T => {
  try {
    return read();
  } catch (error: any) {
    console.error(error);
    return fallback;
  }
};

const readJSON = (key: string) => {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : null;
};

const sizeOf = (key: string) => localStorage.getItem(key)?.length || 0;

const isQuotaExceededError = (error: any) => {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" ||
      error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      error.name === "QUOTA_EXCEEDED_ERR" ||
      error.code === 22 ||
      error.code === 1014)
  );
};

// in-memory state (this tab's current state) versions. Currently just
// timestamps of the last time the state was saved to browser storage.
const versions: Record<SharedState, number> = { drawing: -1, files: -1 };

const markSaved = (state: SharedState) =>
  attempt(() => {
    const timestamp = Date.now();
    localStorage.setItem(VERSION_KEYS[state], JSON.stringify(timestamp));
    versions[state] = timestamp;
  }, undefined);

export const browserStorage: BrowserStorage = {
  loadDrawing: () => ({
    elements: attempt<ExcalidrawElement[]>(
      () => readJSON(KEYS.ELEMENTS) ?? [],
      [],
    ),
    appState: attempt(() => {
      const appState = readJSON(KEYS.APP_STATE) as Partial<AppState> | null;
      return (
        appState &&
        ({
          ...getDefaultAppState(),
          ...clearAppStateForLocalStorage(appState),
        } as AppState)
      );
    }, null),
  }),

  saveDrawing: (elements, appState) => {
    try {
      localStorage.setItem(KEYS.ELEMENTS, JSON.stringify(elements));
      localStorage.setItem(KEYS.APP_STATE, JSON.stringify(appState));
      markSaved("drawing");
      return "saved";
    } catch (error: any) {
      // Unable to access window.localStorage
      console.error(error);
      return isQuotaExceededError(error) ? "full" : "failed";
    }
  },

  loadRawDrawing: () => ({
    elements: localStorage.getItem(KEYS.ELEMENTS),
    appState: localStorage.getItem(KEYS.APP_STATE),
  }),

  getSizes: () =>
    attempt(
      () => {
        const scene = sizeOf(KEYS.ELEMENTS);
        return {
          scene,
          total: scene + sizeOf(KEYS.APP_STATE) + sizeOf(KEYS.COLLAB),
        };
      },
      { scene: 0, total: 0 },
    ),

  isNewer: (state) =>
    JSON.parse(localStorage.getItem(VERSION_KEYS[state]) || "-1") >
    versions[state],
  markSaved,
  resetVersions: () =>
    attempt(() => {
      for (const state of ["drawing", "files"] as const) {
        localStorage.setItem(VERSION_KEYS[state], "-1");
        versions[state] = -1;
      }
    }, undefined),

  loadUsername: () =>
    attempt(() => readJSON(KEYS.COLLAB)?.username ?? null, null),
  saveUsername: (username) =>
    attempt(
      () => localStorage.setItem(KEYS.COLLAB, JSON.stringify({ username })),
      undefined,
    ),

  loadTheme: () => localStorage.getItem(KEYS.THEME) as Theme | "system" | null,
  saveTheme: (theme) => localStorage.setItem(KEYS.THEME, theme),

  loadLanguage: () => {
    const detected = languageDetector.detect();
    return Array.isArray(detected) ? detected[0] : detected;
  },
  saveLanguage: (langCode) => languageDetector.cacheUserLanguage(langCode),

  loadDebugState: () =>
    attempt(() => readJSON(KEYS.DEBUG), null) ?? { enabled: false },
  saveDebugState: (debug) =>
    attempt(
      () => localStorage.setItem(KEYS.DEBUG, JSON.stringify(debug)),
      undefined,
    ),

  dump: () => {
    const all: Record<string, unknown> = {};
    for (const [key, value] of Object.entries({ ...localStorage })) {
      try {
        all[key] = JSON.parse(value);
      } catch {
        all[key] = value;
      }
    }
    return JSON.stringify(all);
  },
  clear: () => localStorage.clear(),

  files: {
    get: (ids) => getMany<BinaryFileData | undefined>([...ids], filesStore),
    getAll: () => entries<FileId, BinaryFileData>(filesStore),
    set: (files) => setMany(files, filesStore),
    delete: (id) => del(id, filesStore),
  },

  library: {
    load: async () =>
      (await get<LibraryPersistedData>("libraryData", libraryStore)) || null,
    save: (data) => set("libraryData", data, libraryStore),
  },

  legacyLibrary: {
    load: () => {
      const libraryItems: ImportedDataState["libraryItems"] = readJSON(
        KEYS.LEGACY_LIBRARY,
      );
      return libraryItems ? { libraryItems } : null;
    },
    clear: () => localStorage.removeItem(KEYS.LEGACY_LIBRARY),
  },

  chats: {
    loadChats: async () => {
      try {
        return (await get<SavedChats>("ttdChats", chatsStore)) || [];
      } catch (error) {
        console.warn("Failed to load TTD chats from IndexedDB:", error);
        return [];
      }
    },
    saveChats: async (chats) => {
      try {
        await set("ttdChats", chats, chatsStore);
      } catch (error) {
        console.warn("Failed to save TTD chats to IndexedDB:", error);
        throw error;
      }
    },
  },
};
