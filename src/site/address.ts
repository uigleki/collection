export const siteTitle = "Perfect Collection";

/** Every canonical URL is on this origin, not on the current host: a preview must not declare itself the site. */
export const origin = "https://spotless.pages.dev";

/** The size of public/og.jpg, px. */
export const card = { width: 1200, height: 630 } as const;

/** The license of the collection's text and curation. */
export const contentLicense = {
  name: "CC BY-SA 4.0",
  url: "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;

export const workPath = (slug: string) => `/works/${slug}`;

/** <path>.html, not <path>/index.html: the host serves the first at the bare path and redirects the second to one with a slash at its end. */
export const pageFile = (path: string) =>
  path === "/" ? "index.html" : `${path.slice(1)}.html`;
