const PRELOADED = [
  "Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9",
  "Assistant/Assistant-SemiBold",
];

/**
 * Loads the fonts of the first screen early, so that text doesn't change its look while the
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
