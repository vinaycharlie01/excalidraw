/**
 * The composition root: the only place that knows which adapters stand behind
 * the ports, and where they are configured.
 */
import { createAI } from "./adapters/secondary/ai";
import { browserStorage } from "./adapters/secondary/browser/storage";
import { downloads } from "./adapters/secondary/browser/downloads";
import { sentry } from "./adapters/secondary/sentry";
import {
  createServer,
  createSharedDrawings,
} from "./adapters/secondary/server";
import { createRoomServer } from "./adapters/secondary/socketio";
import { providePorts } from "./ports";

const env = import.meta.env;

const storage = createServer(env.VITE_APP_STORAGE_URL);

providePorts({
  roomScenes: storage.roomScenes,
  files: storage.files,
  sharedDrawings: createSharedDrawings({
    getUrl: env.VITE_APP_BACKEND_V2_GET_URL,
    postUrl: env.VITE_APP_BACKEND_V2_POST_URL,
  }),
  roomServer: createRoomServer(env.VITE_APP_WS_SERVER_URL),
  ai: createAI(env.VITE_APP_AI_BACKEND),
  errors: sentry,
  browser: browserStorage,
  downloads,
});
