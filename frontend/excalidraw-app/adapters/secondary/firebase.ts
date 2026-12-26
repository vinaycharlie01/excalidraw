/** Firebase, as on excalidraw.com: Firestore for rooms, Storage for images. */
import { saveEach } from "./saveEach";

import type { Bytes } from "firebase/firestore";
import type { UploadMetadata } from "firebase/storage";
import type {
  EncryptedFile,
  EncryptedScene,
  FileOwner,
  FileStorage,
  PlusTransfer,
  RoomScenes,
} from "../../ports";

// 1 year (https://stackoverflow.com/a/25201898/927631)
const FILE_CACHE_MAX_AGE_SEC = 31536000;

type StoredScene = {
  sceneVersion: number;
  iv: Bytes;
  ciphertext: Bytes;
};

const fromStoredScene = (data: StoredScene): EncryptedScene => ({
  iv: data.iv.toUint8Array() as Uint8Array<ArrayBuffer>,
  ciphertext: data.ciphertext.toUint8Array() as Uint8Array<ArrayBuffer>,
});

const lazy = <T>(load: () => Promise<T>) => {
  let promise: Promise<T> | null = null;
  return () =>
    (promise ??= load().catch((error) => {
      promise = null;
      throw error;
    }));
};

const parseConfig = (json: string): Record<string, any> => {
  try {
    return JSON.parse(json);
  } catch (error: any) {
    console.warn(`Error JSON parsing firebase config. Supplied value: ${json}`);
    return {};
  }
};

export const createFirebase = (
  configJson: string,
): { roomScenes: RoomScenes; files: FileStorage; plus: PlusTransfer } => {
  const config = parseConfig(configJson);

  const initialize = lazy(async () => {
    const sdk = await import("./firebaseSDK");
    return { sdk, app: sdk.initializeApp(config) };
  });

  const loadFirestore = lazy(async () => {
    const { sdk, app } = await initialize();
    return { ...sdk, firestore: sdk.getFirestore(app) };
  });

  const loadStorage = lazy(async () => {
    const { sdk, app } = await initialize();
    return { ...sdk, storage: sdk.getStorage(app) };
  });

  const upload = async (
    path: string,
    data: Blob | Uint8Array,
    metadata: UploadMetadata,
  ) => {
    const { storage, ref, uploadBytes } = await loadStorage();
    await uploadBytes(ref(storage, path), data, metadata);
  };

  const uploadFiles = async (
    folder: string,
    files: readonly EncryptedFile[],
  ) => {
    // failing to load the SDK must fail the whole save rather than be reported
    // per file as `erroredFiles` (which share links ignore, and collab never
    // retries)
    await loadStorage();
    return saveEach(files, ({ id, buffer }) =>
      upload(`${folder}/${id}`, buffer, {
        cacheControl: `public, max-age=${FILE_CACHE_MAX_AGE_SEC}`,
      }),
    );
  };

  const folderOf = ({ type, id }: FileOwner) => `files/${type}/${id}`;

  return {
    roomScenes: {
      load: async (roomId) => {
        const { firestore, doc, getDoc } = await loadFirestore();
        const snapshot = await getDoc(doc(firestore, "scenes", roomId));
        return snapshot.exists()
          ? fromStoredScene(snapshot.data() as StoredScene)
          : null;
      },

      update: async (roomId, update) => {
        const { firestore, doc, runTransaction, Bytes } = await loadFirestore();
        const docRef = doc(firestore, "scenes", roomId);

        return runTransaction(firestore, async (transaction) => {
          const snapshot = await transaction.get(docRef);
          const scene = await update(
            snapshot.exists()
              ? fromStoredScene(snapshot.data() as StoredScene)
              : null,
          );
          const stored: StoredScene = {
            sceneVersion: scene.sceneVersion,
            ciphertext: Bytes.fromUint8Array(scene.ciphertext),
            iv: Bytes.fromUint8Array(scene.iv),
          };
          if (snapshot.exists()) {
            transaction.update(docRef, stored);
          } else {
            transaction.set(docRef, stored);
          }
          return scene;
        });
      },
    },

    files: {
      save: (owner, files) => uploadFiles(`/${folderOf(owner)}`, files),

      load: async (owner, id) => {
        const url = `https://firebasestorage.googleapis.com/v0/b/${
          config.storageBucket
        }/o/${encodeURIComponent(folderOf(owner))}%2F${id}`;
        const response = await fetch(`${url}?alt=media`);
        return response.status < 400
          ? new Uint8Array(await response.arrayBuffer())
          : null;
      },
    },

    plus: {
      saveScene: (id, scene, name) =>
        upload(`/migrations/scenes/${id}`, scene, {
          customMetadata: {
            data: JSON.stringify({ version: 2, name }),
            created: Date.now().toString(),
          },
        }),
      saveFiles: (id, files) =>
        uploadFiles(`/migrations/files/scenes/${id}`, files),
    },
  };
};
