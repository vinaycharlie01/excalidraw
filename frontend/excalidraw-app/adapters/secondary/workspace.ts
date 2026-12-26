/** What the Go server keeps for this browser, which it knows by a cookie. */
import {
  clearAppStateForLocalStorage,
  getDefaultAppState,
} from "@excalidraw/excalidraw/appState";
import { debounce } from "@excalidraw/common";

import type { SavedChats } from "@excalidraw/excalidraw/components/TTDDialog/types";
import type { LibraryPersistedData } from "@excalidraw/excalidraw/data/library";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";

import type { Drawing, Settings, Workspace } from "../../ports";

const SETTINGS_DELAY_MS = 500;
/** Browsers finish requests of closed pages up to 64 KiB, all together. */
const MAX_KEEPALIVE_BYTES = 48 * 1024;

/** @param storageUrl such as "/api/v1" */
export const createWorkspace = (storageUrl: string): Workspace => {
  const base = `${storageUrl.replace(/\/$/, "")}/workspace`;

  const send = (path: string, init: RequestInit = {}) =>
    // the server may be on another port, in development
    fetch(`${base}${path}`, { credentials: "include", ...init });

  const create = async () => {
    const response = await send("", { method: "POST" });
    if (!response.ok) {
      throw new Error(`workspace: ${response.status}`);
    }
  };

  /** @param expected statuses, besides successful ones, to return */
  const request = async (
    path: string,
    init?: RequestInit,
    expected: number[] = [],
  ) => {
    let response = await send(path, init);
    if (response.status === 401) {
      // the cookie is gone
      await create();
      response = await send(path, init);
    }
    if (!response.ok && !expected.includes(response.status)) {
      throw new Error(`workspace: ${response.status}`);
    }
    return response;
  };

  const load = async <T>(path: string): Promise<T | null> => {
    const response = await request(path);
    return response.status === 204 ? null : response.json();
  };

  const save = (path: string, data: unknown) =>
    request(path, {
      method: "PUT",
      body: JSON.stringify(data),
      headers: { "If-Match": "*" },
    });

  // settings
  // ---------------------------------------------------------------------------

  let settings: Partial<Settings> = {};
  let changed: Partial<Settings> = {};

  const loadSettings = async () => {
    settings = { ...(await load<Partial<Settings>>("/settings")), ...changed };
  };

  const saveSettings = debounce(async () => {
    const body = JSON.stringify(changed);
    changed = {};
    try {
      await request("/settings", { method: "PATCH", body, keepalive: true });
    } catch (error) {
      // sent again with the next change
      changed = { ...JSON.parse(body), ...changed };
      console.warn(error);
    }
  }, SETTINGS_DELAY_MS);

  // the drawing
  // ---------------------------------------------------------------------------

  /** that this tab has; `null` for none */
  let version: string | null = null;
  /** as it's on the server */
  let saved = "";
  let sendingLarge = false;

  const readDrawing = async (response: Response): Promise<Drawing> => {
    if (response.status === 204) {
      version = null;
      saved = "";
      return { elements: [], appState: null };
    }
    const body = await response.text();
    version = response.headers.get("ETag");
    saved = body;
    const { elements, appState } = JSON.parse(body);
    return {
      elements: elements ?? [],
      appState: appState && {
        ...getDefaultAppState(),
        ...clearAppStateForLocalStorage(appState),
      },
    };
  };

  return {
    open: async () => {
      await create();
      await loadSettings();
    },

    settings: {
      get: (name) => settings[name] ?? null,
      set: (name, value) => {
        if (JSON.stringify(settings[name]) !== JSON.stringify(value)) {
          settings[name] = value;
          changed[name] = value;
          saveSettings();
        }
      },
      flush: () => saveSettings.flush(),
    },

    drawing: {
      load: async () => readDrawing(await request("/drawing")),

      loadNewer: async () => {
        const response = await request(
          "/drawing",
          version ? { headers: { "If-None-Match": version } } : {},
          [304],
        );
        if (
          response.status === 304 ||
          (response.status === 204 && version === null)
        ) {
          return null;
        }
        const drawing = await readDrawing(response);
        await loadSettings();
        return drawing;
      },

      save: async (elements, appState) => {
        const body = JSON.stringify({ elements, appState });
        if (body === saved && version !== "*") {
          return "saved";
        }
        const data = new TextEncoder().encode(body);
        const keepalive = data.length <= MAX_KEEPALIVE_BYTES;
        sendingLarge = !keepalive;
        try {
          const response = await request(
            "/drawing",
            {
              method: "PUT",
              body: data,
              keepalive,
              headers: version
                ? { "If-Match": version }
                : { "If-None-Match": "*" },
            },
            [412],
          );
          if (response.status === 412) {
            return "conflict";
          }
          version = response.headers.get("ETag");
          saved = body;
          return "saved";
        } finally {
          sendingLarge = false;
        }
      },

      overwrite: () => {
        version = "*";
      },
      isSendingLarge: () => sendingLarge,
      dump: () => saved,
      clear: async () => {
        await save("/drawing", { elements: [], appState: null });
      },
    },

    images: {
      load: async (id) => {
        const response = await request(`/files/${id}`, {}, [404]);
        return response.ok
          ? (response.json() as Promise<BinaryFileData>)
          : null;
      },
      save: async (image) => {
        await save(`/files/${image.id}`, image);
      },
    },

    library: {
      load: () => load<LibraryPersistedData>("/library"),
      save: async (data) => {
        await save("/library", data);
      },
    },

    chats: {
      loadChats: async () => {
        try {
          const chats = (await load<SavedChats>("/chats")) ?? [];
          return chats.map((chat) => ({
            ...chat,
            messages: chat.messages.map((message) => ({
              ...message,
              timestamp: new Date(message.timestamp),
            })),
          }));
        } catch (error) {
          console.warn("Failed to load the chats:", error);
          return [];
        }
      },
      saveChats: async (chats) => {
        await save("/chats", chats);
      },
    },
  };
};
