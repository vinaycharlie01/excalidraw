import { vi } from "vitest";

import { createWorkspace } from "../adapters/secondary/workspace";

type Answer = { status: number; body?: unknown; version?: string };

/** Answers the requests with these, in turn, and records them. */
const serve = (...answers: Answer[]) => {
  const requests: { path: string; method: string; headers: any }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const { status, body, version } = answers[requests.length];
    requests.push({
      path: url,
      method: init.method ?? "GET",
      headers: init.headers,
    });
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: version ? { ETag: version } : {},
    });
  });
  return requests;
};

describe("workspace", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const loaded = { status: 200, body: { elements: [] }, version: '"1"' };

  it.each([
    ["a new drawing", { status: 204 }, { "If-None-Match": "*" }],
    ["the version it loaded", loaded, { "If-Match": '"1"' }],
  ])("only replaces %s", async (_, answer, headers) => {
    const requests = serve(answer, { status: 204, version: '"2"' });
    const { drawing } = createWorkspace("/api/v1/");
    await drawing.load();
    expect(await drawing.save([], { name: "new" })).toBe("saved");
    expect(requests[1]).toEqual({
      path: "/api/v1/workspace/drawing",
      method: "PUT",
      headers,
    });
  });

  it("tells when another tab saved something", async () => {
    serve(loaded, { status: 412 });
    const { drawing } = createWorkspace("/api/v1");
    await drawing.load();
    expect(await drawing.save([], { name: "new" })).toBe("conflict");
  });

  it("only loads what is newer", async () => {
    const requests = serve(loaded, { status: 304 });
    const { drawing } = createWorkspace("/api/v1");
    await drawing.load();
    expect(await drawing.loadNewer()).toBe(null);
    expect(requests[1].headers).toEqual({ "If-None-Match": '"1"' });
  });

  it("gets a new workspace when the cookie is gone", async () => {
    const requests = serve({ status: 401 }, { status: 204 }, { status: 204 });
    await createWorkspace("/api/v1").library.save({ libraryItems: [] });
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "PUT /api/v1/workspace/library",
      "POST /api/v1/workspace",
      "PUT /api/v1/workspace/library",
    ]);
  });

  it("fails when the server does", async () => {
    serve({ status: 500 });
    const { drawing } = createWorkspace("/api/v1");
    await expect(drawing.save([], {})).rejects.toThrow("500");
  });

  it("keeps settings that weren't sent, and sends them again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const requests = serve({ status: 500 }, { status: 204 });
    const { settings } = createWorkspace("/api/v1");
    settings.set("username", "Ada");
    settings.flush();
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    settings.set("theme", "dark");
    settings.flush();
    expect(requests).toHaveLength(2);
    expect(settings.get("username")).toBe("Ada");
    vi.restoreAllMocks();
  });
});
