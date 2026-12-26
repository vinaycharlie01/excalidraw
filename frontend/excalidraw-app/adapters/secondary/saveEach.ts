import type { EncryptedFile, SavedFiles } from "../../ports";

/** Saves files side by side, and tells which ones failed. */
export const saveEach = async (
  files: readonly EncryptedFile[],
  save: (file: EncryptedFile) => Promise<unknown>,
): Promise<SavedFiles> => {
  const result: SavedFiles = { savedFiles: [], erroredFiles: [] };
  await Promise.all(
    files.map(async (file) => {
      try {
        await save(file);
        result.savedFiles.push(file.id);
      } catch {
        result.erroredFiles.push(file.id);
      }
    }),
  );
  return result;
};
