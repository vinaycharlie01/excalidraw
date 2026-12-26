import { vi } from "vitest";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";

import { syncInvalidIndices } from "@excalidraw/element";

import type { FileId } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import type { Socket } from "socket.io-client";

import type Portal from "../collab/Portal";
import type { SyncableExcalidrawElement } from "../data/syncable";

vi.stubEnv("VITE_APP_STORAGE_URL", "/api/v1");

vi.mock("../data/firebaseSDK", () => {
  throw new Error("Firebase must not be used");
});

/** what excalidraw-server does */
const createServer = () => {
  const stored = new Map<string, { data: Uint8Array; version: number }>();
  let beforePut: (() => void) | null = null;

  const respond = async (url: string, init?: RequestInit) => {
    const entry = stored.get(url);
    if (init?.method !== "PUT") {
      return entry
        ? new Response(entry.data as Uint8Array<ArrayBuffer>, {
            headers: { ETag: `"${entry.version}"` },
          })
        : new Response("", { status: 404 });
    }
    beforePut?.();
    beforePut = null;
    const now = stored.get(url);
    const headers = new Headers(init.headers);
    if (
      url.endsWith("/scene") &&
      (now
        ? headers.get("If-Match") !== `"${now.version}"`
        : headers.get("If-None-Match") !== "*")
    ) {
      return new Response("", { status: 412 });
    }
    stored.set(url, {
      data: init.body as Uint8Array,
      version: (now?.version ?? 0) + 1,
    });
    return new Response(null, { status: 204 });
  };

  return {
    stored,
    respond,
    /** runs `callback` once, right before the next write arrives */
    interfere: (callback: () => void) => {
      beforePut = callback;
    },
  };
};

const roomKey = "a".repeat(22);

const createPortal = () =>
  ({
    roomId: "room",
    roomKey,
    socket: {} as Socket,
  } as Portal);

const createElement = (id: string) =>
  syncInvalidIndices([
    API.createElement({ type: "rectangle", id, width: 10, height: 10 }),
  ]) as unknown as SyncableExcalidrawElement[];

const appState = getDefaultAppState() as AppState;

describe("storage on excalidraw-server", () => {
  let server: ReturnType<typeof createServer>;

  beforeEach(() => {
    server = createServer();
    vi.stubGlobal("fetch", server.respond);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves the scene of a room, and merges what is there already", async () => {
    const { loadFromFirebase, saveToFirebase, isSavedToFirebase } =
      await import("../data/firebase");
    expect(await loadFromFirebase("room", roomKey, null)).toBe(null);

    const portal = createPortal();
    const elements = createElement("a");
    expect(isSavedToFirebase(portal, elements)).toBe(false);
    await saveToFirebase(portal, elements, appState);
    expect(isSavedToFirebase(portal, elements)).toBe(true);

    await saveToFirebase(createPortal(), createElement("b"), appState);
    const loaded = await loadFromFirebase("room", roomKey, null);
    expect(loaded?.map(({ id }) => id).sort()).toEqual(["a", "b"]);

    const { data } = server.stored.get("/api/v1/rooms/room/scene")!;
    expect(new TextDecoder().decode(data)).not.toContain("rectangle");
  });

  it("merges again when someone else saves meanwhile", async () => {
    const { loadFromFirebase, saveToFirebase } = await import(
      "../data/firebase"
    );
    const url = "/api/v1/rooms/room/scene";
    await saveToFirebase(createPortal(), createElement("other"), appState);
    const other = server.stored.get(url)!;
    server.stored.delete(url);

    server.interfere(() => server.stored.set(url, other));
    await saveToFirebase(createPortal(), createElement("own"), appState);

    const loaded = await loadFromFirebase("room", roomKey, null);
    expect(loaded?.map(({ id }) => id).sort()).toEqual(["other", "own"]);
  });

  it("stores images, and tells which ones failed", async () => {
    const { saveFilesToFirebase } = await import("../data/firebase");
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.endsWith("/bad")
        ? Promise.resolve(new Response("", { status: 413 }))
        : server.respond(url, init),
    );
    const buffer = new Uint8Array([1]);
    expect(
      await saveFilesToFirebase({
        prefix: "/files/shareLinks/link",
        files: [
          { id: "good" as FileId, buffer },
          { id: "bad" as FileId, buffer },
        ],
      }),
    ).toEqual({ savedFiles: ["good"], erroredFiles: ["bad"] });
    expect([...server.stored.keys()]).toEqual([
      "/api/v1/files/shareLinks/link/good",
    ]);
  });
});
