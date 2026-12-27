/** Direction 3: the work comes out of the letters it was seen through, and goes back into them. */
import { start } from "../engine.ts";

start({
  form: (home, [top, bottom]) => ({
    clipPath: `inset(${(top * home * 100).toFixed(3)}% 0 ${(bottom * home * 100).toFixed(3)}% 0)`,
    opacity: Math.min(1, (1 - home) * 5),
  }),
});
