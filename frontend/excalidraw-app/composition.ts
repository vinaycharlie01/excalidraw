/**
 * The composition root: the only place that knows which adapters stand behind
 * the ports, and where they are configured.
 */
import { createAI } from "./adapters/secondary/ai";
import { browserStorage } from "./adapters/secondary/browser/storage";
import { downloads } from "./adapters/secondary/browser/downloads";
import { createFirebase } from "./adapters/secondary/firebase";
import { sentry } from "./adapters/secondary/sentry";
import {
  createServer,
  createSharedDrawings,
} from "./adapters/secondary/server";
import { createRoomServer } from "./adapters/secondary/socketio";
import { providePorts } from "./ports";

const env = import.meta.env;

const firebase = createFirebase(env.VITE_APP_FIREBASE_CONFIG);
// excalidraw-server (../../backend) if there is one, Firebase otherwise
const storage = env.VITE_APP_STORAGE_URL
  ? createServer(env.VITE_APP_STORAGE_URL)
  : firebase;

providePorts({
  roomScenes: storage.roomScenes,
  files: storage.files,
  sharedDrawings: createSharedDrawings({
    getUrl: env.VITE_APP_BACKEND_V2_GET_URL,
    postUrl: env.VITE_APP_BACKEND_V2_POST_URL,
  }),
  roomServer: createRoomServer(env.VITE_APP_WS_SERVER_URL),
  // Excalidraw+ looks there, whatever the app itself uses
  plus: firebase.plus,
  ai: createAI(env.VITE_APP_AI_BACKEND),
  errors: sentry,
  browser: browserStorage,
  downloads,
});
