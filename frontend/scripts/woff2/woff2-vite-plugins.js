const PRELOADED = [
  "Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9",
  // only the latin range
  "Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTQ3j6zbXWjgeg",
  "Assistant/Assistant-SemiBold",
  "ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4",
];

/**
 * Loads the default fonts early, so that text doesn't change its look while the
 * app starts. All fonts come from the server of the app.
 *
 * @returns {import("vite").PluginOption}
 */
module.exports.woff2BrowserPlugin = () => ({
  name: "woff2BrowserPlugin",
  apply: "build",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("excalidraw-app/index.html")) {
      const links = PRELOADED.map(
        (font) =>
          `<link rel="preload" href="/fonts/${font}.woff2" as="font" type="font/woff2" crossorigin="anonymous" />`,
      );
      return code.replace(
        "<!-- PLACEHOLDER:EXCALIDRAW_APP_FONTS -->",
        `<script>window.EXCALIDRAW_ASSET_PATH = "/";</script>\n${links.join(
          "\n",
        )}`,
      );
    }
  },
});
