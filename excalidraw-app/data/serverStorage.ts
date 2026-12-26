/**
 * Where `excalidraw-server` (cmd/excalidraw-server) keeps rooms and images.
 * Without it, they are kept in Firebase. Either only ever gets encrypted data.
 */
const STORAGE_URL = import.meta.env.VITE_APP_STORAGE_URL;

export const isServerStorageEnabled = () => !!STORAGE_URL;

const request = async (path: string, init?: RequestInit) => {
  const response = await fetch(
    `${STORAGE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`,
    init,
  );
  return response;
};

const assertOk = (response: Response) => {
  if (!response.ok) {
    throw new Error(`server storage: ${response.status}`);
  }
};

/** @param path `files/rooms/<room>/<id>` or `files/shareLinks/<link>/<id>` */
export const putFile = async (path: string, data: Uint8Array) => {
  assertOk(
    await request(path, {
      method: "PUT",
      body: data as Uint8Array<ArrayBuffer>,
    }),
  );
};

export const getFile = (path: string) => request(path);

type StoredScene = { data: Uint8Array<ArrayBuffer>; version: string };

export const getScene = async (roomId: string): Promise<StoredScene | null> => {
  const response = await request(`rooms/${roomId}/scene`);
  if (response.status === 404) {
    return null;
  }
  assertOk(response);
  const version = response.headers.get("ETag");
  if (!version) {
    throw new Error("server storage: scene without a version");
  }
  return { data: new Uint8Array(await response.arrayBuffer()), version };
};

/** as many as Firestore makes */
const MAX_ATTEMPTS = 5;

/**
 * Replaces the scene of a room by what `update` makes of it. When someone
 * else replaces it meanwhile, it's done again with the scene they stored.
 *
 * @returns the scene that was stored
 */
export const updateScene = async (
  roomId: string,
  update: (
    previous: Uint8Array<ArrayBuffer> | null,
  ) => Promise<Uint8Array<ArrayBuffer>>,
): Promise<Uint8Array<ArrayBuffer>> => {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const previous = await getScene(roomId);
    const data = await update(previous?.data ?? null);
    const response = await request(`rooms/${roomId}/scene`, {
      method: "PUT",
      body: data,
      headers: previous
        ? { "If-Match": previous.version }
        : { "If-None-Match": "*" },
    });
    if (response.status !== 412) {
      assertOk(response);
      return data;
    }
  }
  throw new Error("server storage: the scene keeps changing");
};
