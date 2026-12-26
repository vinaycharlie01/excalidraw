/**
 * What the app needs from the outside. The interfaces are implemented in
 * `adapters/secondary`, and `composition.ts` picks the implementations.
 *
 * Whatever goes to a server is encrypted before it gets here.
 */
import type {
  TTDPersistenceAdapter,
  TTTDDialog,
} from "@excalidraw/excalidraw/components/TTDDialog/types";
import type {
  LibraryMigrationAdapter,
  LibraryPersistenceAdapter,
} from "@excalidraw/excalidraw/data/library";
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
export interface FileStorage {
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

/** Where Excalidraw+ picks up the drawings that are exported to it. */
export interface PlusTransfer {
  saveScene(id: string, scene: Blob, name: string): Promise<void>;
  saveFiles(id: string, files: readonly EncryptedFile[]): Promise<SavedFiles>;
}

export interface AI {
  /** `onPartial` gets what there is of the page so far. */
  diagramToCode(
    diagram: { texts: string; image: string; theme: Theme },
    onPartial?: (html: string) => void,
  ): Promise<{ html: string } | { html: null; reason: "rateLimited" }>;
  textToDiagram: TTTDDialog.onTextSubmit;
}

export interface ErrorReporter {
  /** @returns an id to refer to the report by */
  report(error: Error, info: Record<string, unknown>): string;
}

// the browser
// -----------------------------------------------------------------------------

/** What other tabs of the app may have changed. */
export type SharedState = "drawing" | "files";

/** What is kept on this device. */
export interface BrowserStorage {
  loadDrawing(): {
    elements: ExcalidrawElement[];
    appState: AppState | null;
  };
  saveDrawing(
    elements: readonly ExcalidrawElement[],
    appState: Partial<AppState>,
  ): "saved" | "full" | "failed";
  /** as it's stored */
  loadRawDrawing(): { elements: string | null; appState: string | null };
  /** in characters */
  getSizes(): { scene: number; total: number };

  /** whether another tab saved something newer than what is in this one */
  isNewer(state: SharedState): boolean;
  markSaved(state: SharedState): void;
  /** makes this tab ignore what other ones saved until now */
  resetVersions(): void;

  loadUsername(): string | null;
  saveUsername(username: string): void;
  loadTheme(): Theme | "system" | null;
  saveTheme(theme: Theme | "system"): void;
  loadLanguage(): string | undefined;
  saveLanguage(langCode: string): void;
  loadDebugState(): { enabled: boolean };
  saveDebugState(debug: { enabled: boolean }): void;

  /** all of it but the images, the library and the chats, as JSON */
  dump(): string;
  clear(): void;

  files: {
    get(ids: readonly FileId[]): Promise<(BinaryFileData | undefined)[]>;
    getAll(): Promise<[FileId, BinaryFileData][]>;
    set(files: [FileId, BinaryFileData][]): Promise<void>;
    delete(id: FileId): Promise<void>;
  };
  library: LibraryPersistenceAdapter;
  legacyLibrary: LibraryMigrationAdapter;
  chats: TTDPersistenceAdapter;
}

/** Files of the web. */
export interface Downloads {
  get(url: string): Promise<Blob>;
  /** makes Mermaid diagrams work offline from now on */
  cacheMermaid(): void;
}

// -----------------------------------------------------------------------------

export interface Ports {
  roomScenes: RoomScenes;
  roomServer: RoomServer;
  files: FileStorage;
  sharedDrawings: SharedDrawings;
  plus: PlusTransfer;
  ai: AI;
  errors: ErrorReporter;
  browser: BrowserStorage;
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
