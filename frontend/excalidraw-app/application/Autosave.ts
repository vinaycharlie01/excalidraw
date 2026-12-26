/** Saves the drawing and its images to the server while it's being edited. */
import { clearAppStateForLocalStorage } from "@excalidraw/excalidraw/appState";
import {
  CANVAS_SEARCH_TAB,
  DEFAULT_SIDEBAR,
  debounce,
} from "@excalidraw/common";
import {
  getNonDeletedElements,
  hashElementsVersion,
} from "@excalidraw/element";

import type { ExcalidrawElement, FileId } from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";

import { AUTOSAVE_RETRY_TIMEOUT, AUTOSAVE_TIMEOUT } from "../domain/constants";
import { ports } from "../ports";

import { appJotaiStore, atom } from "./state";

import { FileManager } from "./FileManager";
import { FileStatusStore } from "./fileStatusStore";

/** whether the server doesn't have the latest changes, and can't be reached */
export const savingFailedAtom = atom(false);

type Job = {
  elements: readonly ExcalidrawElement[];
  appState: AppState;
  files: BinaryFiles;
  onFilesSaved: () => void;
  /** Another tab saved something else: takes that into the scene. */
  onConflict: () => Promise<void>;
};

const hash = (elements: readonly ExcalidrawElement[]) =>
  hashElementsVersion(getNonDeletedElements(elements));

const persistentAppState = (appState: AppState) => {
  const persistent = clearAppStateForLocalStorage(appState);
  if (
    persistent.openSidebar?.name === DEFAULT_SIDEBAR.name &&
    persistent.openSidebar.tab === CANVAS_SEARCH_TAB
  ) {
    persistent.openSidebar = null;
  }
  return persistent;
};

export class Autosave {
  /** the latest state, while an earlier one is being saved */
  private static waiting: Job | null = null;
  private static running = false;
  private static retryTimer = 0;
  private static paused = false;
  private static savedHash: number | null = null;

  private static enqueue = debounce((job: Job) => {
    this.waiting = job;
    this.run();
  }, AUTOSAVE_TIMEOUT);

  /** One at a time, so that an earlier state never replaces a later one. */
  private static run = async () => {
    if (this.running) {
      return;
    }
    this.running = true;
    window.clearTimeout(this.retryTimer);
    let job: Job | null = null;
    try {
      while (this.waiting) {
        job = this.waiting;
        this.waiting = null;
        await this.saveJob(job);
        appJotaiStore.set(savingFailedAtom, false);
      }
    } catch (error) {
      console.warn(error);
      this.waiting ??= job;
      appJotaiStore.set(savingFailedAtom, true);
      this.retryTimer = window.setTimeout(this.run, AUTOSAVE_RETRY_TIMEOUT);
    } finally {
      this.running = false;
    }
  };

  private static saveJob = async (job: Job) => {
    const { elements, appState, files } = job;
    // images first: other tabs look for them once they see the drawing
    const uploads = this.images.saveFiles({ elements, files });
    // without images, don't wait: the page may be closing
    const erroredFiles = this.images.isSaving()
      ? (await uploads).erroredFiles
      : null;
    job.onFilesSaved();

    const result = await ports().workspace.drawing.save(
      getNonDeletedElements(elements),
      persistentAppState(appState),
    );
    if (result === "conflict") {
      await job.onConflict();
      return;
    }
    this.markSaved(elements);
    if (erroredFiles?.size) {
      throw new Error("some images weren't saved");
    }
  };

  /** Saves in a moment, unless it's paused. */
  static save = (job: Job) => {
    if (!this.isPaused()) {
      this.enqueue(job);
    }
  };

  static flush = () => {
    this.enqueue.flush();
    ports().workspace.settings.flush();
  };

  /** While collaborating, the drawing is kept in the room. */
  static pause = () => {
    this.paused = true;
  };

  static resume = () => {
    this.paused = false;
  };

  static isPaused = () => document.hidden || this.paused;

  /** The server has these elements. */
  static markSaved = (elements: readonly ExcalidrawElement[]) => {
    this.savedHash = hash(elements);
  };

  /** Whether the server may not have these elements. */
  static isUnsaved = (elements: readonly ExcalidrawElement[]) =>
    this.savedHash !== hash(elements);

  /** Whether changes would get lost if the page was closed now. */
  static shouldPreventUnload = () =>
    this.waiting !== null ||
    this.images.isSaving() ||
    ports().workspace.drawing.isSendingLarge();

  static images = new FileManager({
    onFileStatusChange: FileStatusStore.updateStatuses.bind(FileStatusStore),
    getFiles: async (ids) => {
      const loadedFiles: BinaryFileData[] = [];
      const erroredFiles = new Map<FileId, true>();
      await Promise.all(
        ids.map(async (id) => {
          const image = await ports()
            .workspace.images.load(id)
            .catch(() => null);
          if (image) {
            loadedFiles.push(image);
          } else {
            erroredFiles.set(id, true);
          }
        }),
      );
      return { loadedFiles, erroredFiles };
    },
    saveFiles: async ({ addedFiles }) => {
      const savedFiles = new Map<FileId, BinaryFileData>();
      const erroredFiles = new Map<FileId, BinaryFileData>();
      await Promise.all(
        [...addedFiles].map(async ([id, image]) => {
          try {
            await ports().workspace.images.save(image);
            savedFiles.set(id, image);
          } catch (error) {
            console.warn(error);
            erroredFiles.set(id, image);
          }
        }),
      );
      return { savedFiles, erroredFiles };
    },
  });
}
