/** The ports of the app, with a workspace in memory instead of on a server. */
import "../composition";
import { ports } from "../ports";

import type { Drawing, Settings } from "../ports";

let drawing: Drawing = { elements: [], appState: null };
const settings: Partial<Settings> = {};

ports().workspace = {
  open: async () => {},
  settings: {
    get: (name) => settings[name] ?? null,
    set: (name, value) => {
      settings[name] = value;
    },
    flush: () => {},
  },
  drawing: {
    load: async () => drawing,
    loadNewer: async () => null,
    save: async (elements) => {
      drawing = { elements: [...elements], appState: null };
      return "saved";
    },
    overwrite: () => {},
    isSendingLarge: () => false,
    dump: () => "",
    clear: async () => {},
  },
  images: { load: async () => null, save: async () => {} },
  library: { load: async () => null, save: async () => {} },
  chats: { loadChats: async () => [], saveChats: async () => {} },
};
