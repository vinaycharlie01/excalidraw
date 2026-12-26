import { vi } from "vitest";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";

import { syncInvalidIndices } from "@excalidraw/element";

import type { FileId } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import { createServer } from "../adapters/secondary/server";
import {
  isRoomSceneSaved,
  loadRoomScene,
  saveRoomScene,
} from "../application/roomStorage";
import { providePorts } from "../ports";

import type { Ports, RoomConnection } from "../ports";
import type { SyncableExcalidrawElement } from "../domain/syncable";

const storage = createServer("/api/v1");
providePorts(storage as unknown as Ports);

/** what excalidraw-server does */
const createFakeServer = () => {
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

const createRoom = () => ({
  roomId: "room",
  roomKey,
  socket: {} as RoomConnection,
});

const createElement = (id: string) =>
  syncInvalidIndices([
    API.createElement({ type: "rectangle", id, width: 10, height: 10 }),
  ]) as unknown as SyncableExcalidrawElement[];

const appState = getDefaultAppState() as AppState;

describe("storage on excalidraw-server", () => {
  let server: ReturnType<typeof createFakeServer>;

  beforeEach(() => {
    server = createFakeServer();
    vi.stubGlobal("fetch", server.respond);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves the scene of a room, and merges what is there already", async () => {
    expect(await loadRoomScene("room", roomKey, null)).toBe(null);

    const room = createRoom();
    const elements = createElement("a");
    expect(isRoomSceneSaved(room, elements)).toBe(false);
    await saveRoomScene(room, elements, appState);
    expect(isRoomSceneSaved(room, elements)).toBe(true);

    await saveRoomScene(createRoom(), createElement("b"), appState);
    const loaded = await loadRoomScene("room", roomKey, null);
    expect(loaded?.map(({ id }) => id).sort()).toEqual(["a", "b"]);

    const { data } = server.stored.get("/api/v1/rooms/room/scene")!;
    expect(new TextDecoder().decode(data)).not.toContain("rectangle");
  });

  it("merges again when someone else saves meanwhile", async () => {
    const url = "/api/v1/rooms/room/scene";
    await saveRoomScene(createRoom(), createElement("other"), appState);
    const other = server.stored.get(url)!;
    server.stored.delete(url);

    server.interfere(() => server.stored.set(url, other));
    await saveRoomScene(createRoom(), createElement("own"), appState);

    const loaded = await loadRoomScene("room", roomKey, null);
    expect(loaded?.map(({ id }) => id).sort()).toEqual(["other", "own"]);
  });

  it("stores images, and tells which ones failed", async () => {
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.endsWith("/bad")
        ? Promise.resolve(new Response("", { status: 413 }))
        : server.respond(url, init),
    );
    const buffer = new Uint8Array([1]);
    expect(
      await storage.files.save({ type: "shareLinks", id: "link" }, [
        { id: "good" as FileId, buffer },
        { id: "bad" as FileId, buffer },
      ]),
    ).toEqual({ savedFiles: ["good"], erroredFiles: ["bad"] });
    expect([...server.stored.keys()]).toEqual([
      "/api/v1/files/shareLinks/link/good",
    ]);
  });
});
