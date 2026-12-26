import { readdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { promisify } from "util";
import { brotliCompress, constants } from "zlib";

const compress = promisify(brotliCompress);

/** the kinds of files that get smaller by it */
const COMPRESSED = /\.(css|html|js|svg|webmanifest)$/;

/**
 * Puts a file `x.br` next to every file `x` of the build, which the server
 * sends to browsers that accept it. It's a fifth smaller than gzip, but too
 * slow to make while the browser waits.
 *
 * @returns {import("vite").PluginOption}
 */
export const brotliPlugin = () => ({
  name: "brotli",
  apply: "build",
  async writeBundle({ dir }) {
    const files = await readdir(dir, { recursive: true });
    await Promise.all(
      files
        .filter((file) => COMPRESSED.test(file))
        .map(async (file) => {
          const data = await readFile(path.join(dir, file));
          await writeFile(
            path.join(dir, `${file}.br`),
            await compress(data, {
              params: { [constants.BROTLI_PARAM_SIZE_HINT]: data.length },
            }),
          );
        }),
    );
  },
});
