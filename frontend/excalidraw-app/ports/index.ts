/**
 * What the app needs from the outside. The interfaces are implemented in
 * `adapters/secondary`, and `composition.ts` picks the implementations.
 *
 * What is shared, by link or in a room, is encrypted before it gets here. The
 * workspace isn't.
 */
import type {
  TTDPersistenceAdapter,
  TTTDDialog,
} from "@excalidraw/excalidraw/components/TTDDialog/types";
import type { LibraryPersistenceAdapter } from "@excalidraw/excalidraw/data/library";
import type {
  ExcalidrawElement,
  FileId,
  Theme,
} from "@excalidraw/element/types";
import type { AppState, BinaryFileData } from "@excalidraw/excalidraw/types";

// rooms
// -----------------------------------------------------------------------------

export type EncryptedScene = {
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: Uint8Array<ArrayBuffer>;
};

/** The drawings of rooms. */
export interface RoomScenes {
  load(roomId: string): Promise<EncryptedScene | null>;
  /**
   * Replaces the scene of a room by what `update` makes of it. When someone
   * else replaces it meanwhile, it's done again with the scene they stored.
   *
   * @returns the scene that was stored
   */
  update(
    roomId: string,
    update: (
      previous: EncryptedScene | null,
    ) => Promise<EncryptedScene & { sceneVersion: number }>,
  ): Promise<EncryptedScene>;
}

/** A connection to the server that relays messages between the members of a room. */
export interface RoomConnection {
  /** missing until it's connected */
  readonly id?: string;
  on(event: string, handler: (...args: any[]) => void): unknown;
  once(event: string, handler: (...args: any[]) => void): unknown;
  off(event: string, handler?: (...args: any[]) => void): unknown;
  emit(event: string, ...args: any[]): unknown;
  close(): unknown;
}

export interface RoomServer {
  /** Loads the client. The function it resolves to connects. */
  prepare(): Promise<() => RoomConnection>;
  /**
   * Keeps the tabs from all coming back to a restarted server at once.
   *
   * @returns stops the pacing
   */
  paceReconnects(connection: RoomConnection): () => void;
}

// images and shared drawings
// -----------------------------------------------------------------------------

export type FileOwner = { type: "rooms" | "shareLinks"; id: string };

export type EncryptedFile = { id: FileId; buffer: Uint8Array };

export type SavedFiles = { savedFiles: FileId[]; erroredFiles: FileId[] };

/** The images of rooms and shared drawings. */
export interface SharedFiles {
  /** Tells which files failed, and rejects when none could be tried. */
  save(owner: FileOwner, files: readonly EncryptedFile[]): Promise<SavedFiles>;
  load(owner: FileOwner, id: FileId): Promise<Uint8Array | null>;
}

/** The drawings behind shareable links. */
export interface SharedDrawings {
  save(
    data: Uint8Array,
  ): Promise<{ id: string } | { id: null; reason: "tooLarge" | "unknown" }>;
  load(id: string): Promise<ArrayBuffer | null>;
}

// other services
// -----------------------------------------------------------------------------

export interface AI {
  /** `onPartial` gets what there is of the page so far. */
  diagramToCode(
    diagram: { texts: string; image: string; theme: Theme },
    onPartial?: (html: string) => void,
  ): Promise<{ html: string } | { html: null; reason: "rateLimited" }>;
  textToDiagram: TTTDDialog.onTextSubmit;
}

// what the server keeps for this browser
// -----------------------------------------------------------------------------

export type Drawing = {
  elements: readonly ExcalidrawElement[];
  appState: AppState | null;
};

export type Settings = {
  username: string;
  theme: Theme | "system";
  language: string;
  debug: boolean;
  /** what the editor remembers, by its keys */
  editor: Record<string, string>;
};

export interface Workspace {
  /** Loads the settings. To be called once, before the app renders. */
  open(): Promise<void>;

  settings: {
    get<Name extends keyof Settings>(name: Name): Settings[Name] | null;
    /** saves it in a moment */
    set<Name extends keyof Settings>(name: Name, value: Settings[Name]): void;
    /** saves it now */
    flush(): void;
  };

  drawing: {
    load(): Promise<Drawing>;
    /** `null` if this tab has the latest one. Loads the settings, too. */
    loadNewer(): Promise<Drawing | null>;
    /**
     * It's a conflict if another tab saved something that this one didn't load
     * yet. Nothing is saved then.
     */
    save(
      elements: readonly ExcalidrawElement[],
      appState: Partial<AppState>,
    ): Promise<"saved" | "conflict">;
    /** The next `save` replaces whatever other tabs saved. */
    overwrite(): void;
    /** whether something is being saved that closing the page would stop */
    isSendingLarge(): boolean;
    /** as it was last saved */
    dump(): string;
    clear(): Promise<void>;
  };

  images: {
    load(id: FileId): Promise<BinaryFileData | null>;
    save(image: BinaryFileData): Promise<void>;
  };
  library: LibraryPersistenceAdapter;
  chats: TTDPersistenceAdapter;
}

/** Files of the web. */
export interface Downloads {
  get(url: string): Promise<Blob>;
}

// -----------------------------------------------------------------------------

export interface Ports {
  roomScenes: RoomScenes;
  roomServer: RoomServer;
  files: SharedFiles;
  sharedDrawings: SharedDrawings;
  ai: AI;
  workspace: Workspace;
  downloads: Downloads;
}

let provided: Ports | null = null;

/** To be called once, before anything else of the app is imported. */
export const providePorts = (ports: Ports) => {
  provided = ports;
};

export const ports = (): Ports => {
  if (!provided) {
    throw new Error("No ports: import composition.ts before the app");
  }
  return provided;
};
