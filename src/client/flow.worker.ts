/** Off the main thread: a busy page cannot make the ground stutter, and the ground cannot delay a tap or a scroll. */
import { type Order, start } from "./flow.ts";

let tell: ((order: Order) => void) | null = null;
addEventListener("message", ({ data }) => {
  if (data.canvas) {
    const say = (what: string) => () => postMessage(what);
    tell = start(
      data.canvas,
      data.columns,
      data.anyway,
      say("shown"),
      say("failed"),
    );
    if (!tell) postMessage("failed");
  }
  tell?.(data);
});
