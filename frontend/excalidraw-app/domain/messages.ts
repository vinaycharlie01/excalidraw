/** What the members of a room tell each other. */
import type { UserIdleState } from "@excalidraw/common";
import type { ElementPatch } from "@excalidraw/excalidraw";
import type { SceneBounds } from "@excalidraw/element";
import type {
  ExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type { AppState, SocketId } from "@excalidraw/excalidraw/types";

import type { WS_SUBTYPES } from "./constants";

export type SocketUpdateDataSource = {
  INVALID_RESPONSE: {
    type: WS_SUBTYPES.INVALID_RESPONSE;
  };
  SCENE_INIT: {
    type: WS_SUBTYPES.INIT;
    payload: {
      elements: readonly OrderedExcalidrawElement[];
    };
  };
  SCENE_UPDATE: {
    type: WS_SUBTYPES.UPDATE;
    payload: {
      elements: readonly OrderedExcalidrawElement[];
      /** Second message format only. */
      patches?: readonly ElementPatch[];
      /** Sender of the transform and the peer to ask for missing patch bases. */
      socketId?: SocketId;
    };
  };
  MOUSE_LOCATION: {
    type: WS_SUBTYPES.MOUSE_LOCATION;
    payload: {
      socketId: SocketId;
      pointer: {
        x: number;
        y: number;
        tool: "pointer" | "laser";
        /** see `CollaboratorPointer["selectionBoxOrigin"]` */
        selectionBoxOrigin?: { x: number; y: number };
        /** see `CollaboratorPointer["lassoOrigin"]` */
        lassoOrigin?: { x: number; y: number };
      };
      button: "down" | "up";
      /** Missing in the second message format while it stays the same. */
      selectedElementIds?: AppState["selectedElementIds"];
      username: string;
      /**
       * The path since the previous update as `[t, x, y]`, `t` being the
       * sender's clock in ms. Ends at `pointer`. Missing from older clients.
       */
      samples?: [t: number, x: number, y: number][];
      /** sent along with a scene update the pointer made */
      withScene?: boolean;
    };
  };
  USER_VISIBLE_SCENE_BOUNDS: {
    type: WS_SUBTYPES.USER_VISIBLE_SCENE_BOUNDS;
    payload: {
      socketId: SocketId;
      username: string;
      sceneBounds: SceneBounds;
    };
  };
  IDLE_STATUS: {
    type: WS_SUBTYPES.IDLE_STATUS;
    payload: {
      socketId: SocketId;
      userState: UserIdleState;
      username: string;
    };
  };
  /**
   * Second message format: asks the sender of patches for the elements they
   * couldn't be applied to. It sends them to the room, whole.
   */
  ELEMENTS_REQUEST: {
    type: WS_SUBTYPES.ELEMENTS_REQUEST;
    payload: {
      ids: readonly ExcalidrawElement["id"][];
    };
  };
  /**
   * The user with `socketId` joined and is sent the scene by the sender, or
   * is the sender and has the scene already: nobody else sends it. Older
   * clients don't send it, and ignore it.
   */
  JOIN_ANSWERED: {
    type: WS_SUBTYPES.JOIN_ANSWERED;
    payload: {
      socketId: SocketId;
    };
  };
};

export type SocketUpdateData =
  SocketUpdateDataSource[keyof SocketUpdateDataSource] & {
    _brand: "socketUpdateData";
  };
