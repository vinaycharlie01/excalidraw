/** The Go server in ../../../../backend, which keeps rooms, images and links. */
import { IV_LENGTH_BYTES } from "@excalidraw/excalidraw/data/encryption";

import { saveEach } from "./saveEach";

import type {
  EncryptedScene,
  FileOwner,
  FileStorage,
  RoomScenes,
  SharedDrawings,
} from "../../ports";

/** as many as Firestore makes */
const MAX_ATTEMPTS = 5;

/** The server stores a scene as the IV followed by the ciphertext. */
const unpack = (data: Uint8Array<ArrayBuffer>): EncryptedScene => ({
  iv: data.slice(0, IV_LENGTH_BYTES),
  ciphertext: data.slice(IV_LENGTH_BYTES),
});

const pack = ({ iv, ciphertext }: EncryptedScene) => {
  const data = new Uint8Array(iv.length + ciphertext.length);
  data.set(iv);
  data.set(ciphertext, iv.length);
  return data;
};

const assertOk = (response: Response) => {
  if (!response.ok) {
    throw new Error(`server storage: ${response.status}`);
  }
};

/** @param storageUrl such as "/api/v1" */
export const createServer = (
  storageUrl: string,
): { roomScenes: RoomScenes; files: FileStorage } => {
  const base = storageUrl.replace(/\/$/, "");
  const sceneUrl = (roomId: string) => `${base}/rooms/${roomId}/scene`;
  const fileUrl = (owner: FileOwner, id: string) =>
    `${base}/files/${owner.type}/${owner.id}/${id}`;

  const loadScene = async (roomId: string) => {
    const response = await fetch(sceneUrl(roomId));
    if (response.status === 404) {
      return null;
    }
    assertOk(response);
    const version = response.headers.get("ETag");
    if (!version) {
      throw new Error("server storage: scene without a version");
    }
    const scene = unpack(new Uint8Array(await response.arrayBuffer()));
    return { scene, version };
  };

  return {
    roomScenes: {
      load: async (roomId) => (await loadScene(roomId))?.scene ?? null,

      update: async (roomId, update) => {
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          const previous = await loadScene(roomId);
          const scene = await update(previous?.scene ?? null);
          const response = await fetch(sceneUrl(roomId), {
            method: "PUT",
            body: pack(scene),
            headers: previous
              ? { "If-Match": previous.version }
              : { "If-None-Match": "*" },
          });
          if (response.status !== 412) {
            assertOk(response);
            return scene;
          }
        }
        throw new Error("server storage: the scene keeps changing");
      },
    },

    files: {
      save: (owner, files) =>
        saveEach(files, async ({ id, buffer }) =>
          assertOk(
            await fetch(fileUrl(owner, id), {
              method: "PUT",
              body: buffer as Uint8Array<ArrayBuffer>,
            }),
          ),
        ),

      load: async (owner, id) => {
        const response = await fetch(fileUrl(owner, id));
        return response.ok
          ? new Uint8Array(await response.arrayBuffer())
          : null;
      },
    },
  };
};

/** The interface of json.excalidraw.com, which the Go server has as well. */
export const createSharedDrawings = ({
  getUrl,
  postUrl,
}: {
  getUrl: string;
  postUrl: string;
}): SharedDrawings => ({
  save: async (data) => {
    const response = await fetch(postUrl, {
      method: "POST",
      body: data.buffer as ArrayBuffer,
    });
    const json = await response.json();
    if (json.id) {
      return { id: json.id };
    }
    return {
      id: null,
      reason:
        json.error_class === "RequestTooLargeError" ? "tooLarge" : "unknown",
    };
  },

  load: async (id) => {
    const response = await fetch(`${getUrl}${id}`);
    return response.ok ? response.arrayBuffer() : null;
  },
});
