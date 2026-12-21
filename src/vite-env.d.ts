/// <reference types="vite/client" />

/** Palette colors from src/styles/index.css, as #rrggbb (vite.config.ts). */
declare const __PALETTE__: Record<
  "background" | "foreground" | "accent",
  { dark: string; light: string }
>;

/** The README's opening sentence, which is the site's description (vite.config.ts). */
declare const __SITE_DESCRIPTION__: string;

/** The springs as CSS custom properties, for <body> (src/lib/motion.ts). */
declare const __SPRINGS__: Record<`--spring-${string}`, string>;
