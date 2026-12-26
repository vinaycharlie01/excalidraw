/**
 * What a room keeps: its scene and its images. Both are encrypted here, with
 * the key of the room, which no server gets to see.
 */
import { reconcileElements } from "@excalidraw/excalidraw";
import { MIME_TYPES, toBrandedType } from "@excalidraw/common";
import { decompressData } from "@excalidraw/excalidraw/data/encode";
import {
  encryptData,
  decryptData,
} from "@excalidraw/excalidraw/data/encryption";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";
import { getSceneVersion } from "@excalidraw/element";

import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type {
  ExcalidrawElement,
  FileId,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  BinaryFileMetadata,
  DataURL,
} from "@excalidraw/excalidraw/types";

import { getSyncableElements } from "../domain/syncable";
import { ports } from "../ports";

import type { SyncableExcalidrawElement } from "../domain/syncable";
import type { EncryptedScene, FileOwner, RoomConnection } from "../ports";

/** The room that is open, and the connection to it. */
type Room = {
  socket: RoomConnection | null;
  roomId: string | null;
  roomKey: string | null;
};

const encryptElements = async (
  key: string,
  elements: readonly ExcalidrawElement[],
): Promise<EncryptedScene> => {
  const json = JSON.stringify(elements);
  const encoded = new TextEncoder().encode(json);
  const { encryptedBuffer, iv } = await encryptData(key, encoded);

  return { ciphertext: new Uint8Array(encryptedBuffer), iv };
};

const decryptElements = async (
  { iv, ciphertext }: EncryptedScene,
  roomKey: string,
): Promise<readonly ExcalidrawElement[]> => {
  const decrypted = await decryptData(iv, ciphertext, roomKey);
  const decodedData = new TextDecoder("utf-8").decode(
    new Uint8Array(decrypted),
  );
  return JSON.parse(decodedData);
};

/** the version of the scene that is stored, by the connection to its room */
const storedVersions = new WeakMap<RoomConnection, number>();

export const isRoomSceneSaved = (
  { socket, roomId, roomKey }: Room,
  elements: readonly ExcalidrawElement[],
): boolean => {
  if (socket && roomId && roomKey) {
    return storedVersions.get(socket) === getSceneVersion(elements);
  }
  // if no room exists, consider the room saved so that we don't unnecessarily
  // prevent unload (there's nothing we could do at that point anyway)
  return true;
};

export const saveRoomScene = async (
  room: Room,
  elements: readonly SyncableExcalidrawElement[],
  appState: AppState,
) => {
  const { roomId, roomKey, socket } = room;
  if (
    // bail if no room exists as there's nothing we can do at this point
    !roomId ||
    !roomKey ||
    !socket ||
    isRoomSceneSaved(room, elements)
  ) {
    return null;
  }

  const reconcileWithStored = async (stored: EncryptedScene) => {
    const prevStoredElements = getSyncableElements(
      restoreElements(await decryptElements(stored, roomKey), null),
    );
    return getSyncableElements(
      reconcileElements(
        elements,
        prevStoredElements as OrderedExcalidrawElement[] as RemoteExcalidrawElement[],
        appState,
      ),
    );
  };

  const stored = await ports().roomScenes.update(roomId, async (previous) => {
    const next = previous ? await reconcileWithStored(previous) : elements;
    // taken before encrypting: the elements can change meanwhile
    const sceneVersion = getSceneVersion(next);
    return { ...(await encryptElements(roomKey, next)), sceneVersion };
  });

  // what was stored, as the elements in memory could have changed meanwhile
  const storedElements = getSyncableElements(
    restoreElements(await decryptElements(stored, roomKey), null),
  );

  storedVersions.set(socket, getSceneVersion(storedElements));

  return toBrandedType<RemoteExcalidrawElement[]>(storedElements);
};

export const loadRoomScene = async (
  roomId: string,
  roomKey: string,
  socket: RoomConnection | null,
): Promise<readonly SyncableExcalidrawElement[] | null> => {
  const stored = await ports().roomScenes.load(roomId);
  if (!stored) {
    return null;
  }
  const elements = getSyncableElements(
    restoreElements(await decryptElements(stored, roomKey), null, {
      deleteInvisibleElements: true,
    }),
  );

  if (socket) {
    storedVersions.set(socket, getSceneVersion(elements));
  }

  return elements;
};

/** Loads the images of a room or of a shared drawing. */
export const loadFiles = async (
  owner: FileOwner,
  decryptionKey: string,
  filesIds: readonly FileId[],
) => {
  const loadedFiles: BinaryFileData[] = [];
  const erroredFiles = new Map<FileId, true>();

  await Promise.all(
    [...new Set(filesIds)].map(async (id) => {
      try {
        const file = await ports().files.load(owner, id);
        if (!file) {
          erroredFiles.set(id, true);
          return;
        }

        const { data, metadata } = await decompressData<BinaryFileMetadata>(
          file,
          { decryptionKey },
        );

        loadedFiles.push({
          mimeType: metadata.mimeType || MIME_TYPES.binary,
          id,
          dataURL: new TextDecoder().decode(data) as DataURL,
          created: metadata?.created || Date.now(),
          lastRetrieved: metadata?.created || Date.now(),
        });
      } catch (error: any) {
        erroredFiles.set(id, true);
        console.error(error);
      }
    }),
  );

  return { loadedFiles, erroredFiles };
};
