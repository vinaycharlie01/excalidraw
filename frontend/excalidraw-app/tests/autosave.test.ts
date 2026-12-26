import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { vi } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { Autosave } from "../application/Autosave";
import { ports } from "../ports";

import "./ports";

const save = (
  elements: readonly ExcalidrawElement[],
  onConflict = async () => {},
) => {
  Autosave.save({
    elements,
    appState: getDefaultAppState() as any,
    files: {},
    onFilesSaved: () => {},
    onConflict,
  });
  Autosave.flush();
};

describe("Autosave", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    Autosave.resume();
  });

  const one = [API.createElement({ type: "rectangle" })];
  const two = [...one, API.createElement({ type: "diamond" })];
  const three = [...two, API.createElement({ type: "ellipse" })];

  it("saves one at a time, and skips to the latest", async () => {
    const lengths: number[] = [];
    const finish: (() => void)[] = [];
    vi.spyOn(ports().workspace.drawing, "save").mockImplementation(
      (elements) => {
        lengths.push(elements.length);
        return new Promise((resolve) => finish.push(() => resolve("saved")));
      },
    );
    save(one);
    save(two);
    save(three);
    expect(lengths).toEqual([1]);
    expect(Autosave.shouldPreventUnload()).toBe(true);

    finish[0]();
    await vi.waitFor(() => expect(lengths).toEqual([1, 3]));
    finish[1]();
    await vi.waitFor(() => expect(Autosave.isUnsaved(three)).toBe(false));
    expect(Autosave.shouldPreventUnload()).toBe(false);
  });

  it("tries again when it fails", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const saveDrawing = vi
      .spyOn(ports().workspace.drawing, "save")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue("saved");
    save(two);
    await vi.advanceTimersByTimeAsync(1000);
    expect(Autosave.isUnsaved(two)).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(saveDrawing).toHaveBeenCalledTimes(2);
    expect(Autosave.isUnsaved(two)).toBe(false);
  });

  it("asks to merge what another tab saved", async () => {
    vi.spyOn(ports().workspace.drawing, "save").mockResolvedValue("conflict");
    const onConflict = vi.fn(async () => {});
    save(one, onConflict);
    await vi.waitFor(() => expect(onConflict).toHaveBeenCalledTimes(1));
  });

  it("doesn't save while collaborating", () => {
    const saveDrawing = vi.spyOn(ports().workspace.drawing, "save");
    Autosave.pause();
    save(three);
    expect(saveDrawing).not.toHaveBeenCalled();
  });
});
