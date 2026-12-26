import { useUIAppState } from "../../context/ui-appState";
import { lazyDialog } from "../lazyDialog";

import { TTDWelcomeMessage } from "./TTDWelcomeMessage";

import type { TTDPersistenceAdapter, TTTDDialog } from "./types";

const TTDDialogBase = lazyDialog(() =>
  import("./TTDDialogBase").then((module) => module.TTDDialogBase),
);

export const TTDDialog = (
  props:
    | {
        onTextSubmit: TTTDDialog.onTextSubmit;
        renderWelcomeScreen?: TTTDDialog.renderWelcomeScreen;
        renderWarning?: TTTDDialog.renderWarning;
        persistenceAdapter: TTDPersistenceAdapter;
      }
    | { __fallback: true },
) => {
  const appState = useUIAppState();

  if (appState.openDialog?.name !== "ttd") {
    return null;
  }

  return <TTDDialogBase {...props} tab={appState.openDialog.tab} />;
};

TTDDialog.WelcomeMessage = TTDWelcomeMessage;
