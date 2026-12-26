import { vi } from "vitest";

import type { FileId } from "@excalidraw/element/types";

import { createFirebase } from "../adapters/secondary/firebase";

vi.mock("../adapters/secondary/firebaseSDK", () => {
  throw new TypeError(
    "Failed to fetch dynamically imported module: http://localhost/assets/firebaseSDK.js",
  );
});

describe("Firebase storage", () => {
  it("should reject when the Firebase SDK fails to load", async () => {
    await expect(
      createFirebase("{}").files.save({ type: "shareLinks", id: "id" }, [
        { id: "file" as FileId, buffer: new Uint8Array([1]) },
      ]),
    ).rejects.toThrow();
  });
});
