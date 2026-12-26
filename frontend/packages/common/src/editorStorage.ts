/** Where the editor keeps small preferences. The values are JSON. */
export interface EditorStorage {
  get(key: string): string | null;
  /** `null` removes it */
  set(key: string, value: string | null): void;
}

/** Keeps them until the page closes. */
export const createMemoryStorage = (): EditorStorage => {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      if (value === null) {
        values.delete(key);
      } else {
        values.set(key, value);
      }
    },
  };
};

let storage = createMemoryStorage();

/** For host apps that keep them longer. Call it before the editor renders. */
export const setEditorStorage = (hostStorage: EditorStorage) => {
  storage = hostStorage;
};

export const getEditorStorage = () => storage;
