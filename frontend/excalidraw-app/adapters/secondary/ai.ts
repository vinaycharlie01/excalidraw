import { parseSSEStream, TTDStreamFetch } from "@excalidraw/excalidraw";
import { safelyParseJSON } from "@excalidraw/common";

import type { StreamChunk } from "@excalidraw/excalidraw";

import type { AI } from "../../ports";

export const createAI = (backendUrl: string): AI => ({
  diagramToCode: async (diagram, onPartial) => {
    const response = await fetch(
      `${backendUrl}/v1/ai/diagram-to-code/generate-streaming`,
      {
        method: "POST",
        headers: {
          Accept: "text/event-stream",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(diagram),
      },
    );

    if (!response.ok) {
      const text = await response.text();
      const errorJSON = safelyParseJSON(text);

      if (!errorJSON) {
        throw new Error(text);
      }
      if (errorJSON.statusCode === 429) {
        return { html: null, reason: "rateLimited" };
      }
      throw new Error(errorJSON.message || text);
    }

    const reader = response.body?.getReader();

    if (!reader) {
      throw new Error("Generation failed (invalid response)");
    }

    let html = "";
    let streamError: Error | null = null;

    for await (const data of parseSSEStream(reader)) {
      if (data === "[DONE]") {
        break;
      }

      const chunk = safelyParseJSON(data) as StreamChunk | null;

      if (!chunk) {
        continue;
      }

      switch (chunk.type) {
        case "content": {
          if (chunk.delta) {
            html += chunk.delta;
            onPartial?.(html);
          }
          break;
        }
        case "error": {
          streamError = new Error(chunk.error.message || "Generation failed");
          break;
        }
        case "done": {
          break;
        }
      }
    }

    if (streamError) {
      throw streamError;
    }

    if (!html.trim()) {
      throw new Error("Generation failed (invalid response)");
    }

    return { html };
  },

  textToDiagram: ({ onChunk, onStreamCreated, signal, messages }) =>
    TTDStreamFetch({
      url: `${backendUrl}/v1/ai/text-to-diagram/chat-streaming`,
      messages,
      onChunk,
      onStreamCreated,
      extractRateLimits: true,
      signal,
    }),
});
