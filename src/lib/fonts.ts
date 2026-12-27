import light from "@fontsource/ubuntu/files/ubuntu-latin-300-normal.woff2?url";
import italic from "@fontsource/ubuntu/files/ubuntu-latin-400-italic.woff2?url";
import regular from "@fontsource/ubuntu/files/ubuntu-latin-400-normal.woff2?url";
import medium from "@fontsource/ubuntu/files/ubuntu-latin-500-normal.woff2?url";
import mono from "@fontsource/ubuntu-mono/files/ubuntu-mono-latin-400-normal.woff2?url";
import { preload } from "react-dom";
import japanese from "@/assets/fonts/noto-sans-cjk-jp-subset.woff2?url";

const files = { japanese, italic, light, medium, mono, regular };

/**
 * Preload the fonts a page uses, those of its first screen first: they are downloaded in this order.
 * A browser requests a stylesheet's fonts only once a layout needs them, by which time the text is already painted in a fallback font.
 * List every Latin face the page uses, also those further down: the browser gives a font it finds itself a higher priority than a preload, so one left out would be downloaded before the first screen's.
 * Call it while rendering: the prerendered page then carries the preloads in its head.
 */
export function preloadFonts(...names: (keyof typeof files)[]) {
  for (const name of names)
    preload(files[name], {
      as: "font",
      type: "font/woff2",
      crossOrigin: "anonymous",
    });
}
