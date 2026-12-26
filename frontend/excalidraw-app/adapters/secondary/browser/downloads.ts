import { cacheMermaidChunks } from "./cacheMermaidChunks";

import type { Downloads } from "../../../ports";

export const downloads: Downloads = {
  get: async (url) => (await fetch(url)).blob(),
  cacheMermaid: cacheMermaidChunks,
};
