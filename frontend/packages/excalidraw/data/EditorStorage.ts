import { getEditorStorage } from "@excalidraw/common";

import type { EDITOR_LS_KEYS } from "@excalidraw/common";

import type { JSONValue } from "../types";

type Key = typeof EDITOR_LS_KEYS[keyof typeof EDITOR_LS_KEYS];

export class EditorStorage {
  static has = (key: Key) => getEditorStorage().get(key) !== null;

  static get<T extends JSONValue>(key: Key) {
    const value = getEditorStorage().get(key);
    return value === null ? null : (JSON.parse(value) as T);
  }

  static set = (key: Key, value: JSONValue) =>
    getEditorStorage().set(key, JSON.stringify(value));

  static delete = (key: Key) => getEditorStorage().set(key, null);
}
