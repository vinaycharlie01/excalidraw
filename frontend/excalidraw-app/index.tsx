import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { providePreferences } from "@excalidraw/common";

// first: the app expects its ports to be there
import "./composition";

import ExcalidrawApp from "./adapters/primary/ui/App";
import { ports } from "./ports";

const rootElement = document.getElementById("root")!;
const root = createRoot(rootElement);

const { settings, open } = ports().workspace;

providePreferences({
  get: (key) => settings.get("editor")?.[key] ?? null,
  set: (key, value) => {
    const { [key]: _, ...others } = settings.get("editor") ?? {};
    settings.set(
      "editor",
      value === null ? others : { ...others, [key]: value },
    );
  },
});

open()
  // the app says so when it can't save
  .catch(console.warn)
  .then(() =>
    root.render(
      <StrictMode>
        <ExcalidrawApp />
      </StrictMode>,
    ),
  );
