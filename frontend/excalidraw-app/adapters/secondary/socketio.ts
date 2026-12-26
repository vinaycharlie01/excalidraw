import { paceReconnects } from "./reconnectPacing";

import type { Socket } from "socket.io-client";
import type { RoomServer } from "../../ports";

export const createRoomServer = (url: string): RoomServer => ({
  prepare: async () => {
    const { default: connect } = await import(
      /* webpackChunkName: "socketIoClient" */ "socket.io-client"
    );
    return () => connect(url, { transports: ["websocket", "polling"] });
  },
  // every connection is made above
  paceReconnects: (connection) => paceReconnects(connection as Socket),
});
