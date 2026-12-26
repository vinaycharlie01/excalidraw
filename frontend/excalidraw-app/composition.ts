/**
 * The composition root: the only place that knows which adapters stand behind
 * the ports, and where they are configured.
 */
import { createAI } from "./adapters/secondary/ai";
import {
  createServer,
  createSharedDrawings,
} from "./adapters/secondary/server";
import { createRoomServer } from "./adapters/secondary/socketio";
import { createWorkspace } from "./adapters/secondary/workspace";
import { providePorts } from "./ports";

const env = import.meta.env;

const server = createServer(env.VITE_APP_API_URL);

providePorts({
  roomScenes: server.roomScenes,
  files: server.files,
  sharedDrawings: createSharedDrawings({
    getUrl: env.VITE_APP_BACKEND_V2_GET_URL,
    postUrl: env.VITE_APP_BACKEND_V2_POST_URL,
  }),
  roomServer: createRoomServer(env.VITE_APP_WS_SERVER_URL),
  ai: createAI(env.VITE_APP_AI_BACKEND),
  workspace: createWorkspace(env.VITE_APP_API_URL),
  downloads: { get: async (url) => (await fetch(url)).blob() },
});
