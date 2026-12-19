import { beforeEach, describe, expect, it } from "vitest";
import { sky } from "@/scene/skyState.ts";
import { createPageSky } from "./sky.ts";

describe("createPageSky", () => {
  beforeEach(() => {
    sky.targetNight = 1;
  });

  it("applies a page's request only while the page is shown", () => {
    const page = createPageSky();
    page.setDim(1);
    page.setReached(5, true);
    expect(sky).toMatchObject({ dim: 0, targetNight: 1 });
    const hide = page.show();
    expect(sky).toMatchObject({ dim: 1, targetNight: 5 });
    hide();
    expect(sky.dim).toBe(0);
  });

  // Pages overlap during a page change, and the outgoing page may be removed last: neither that nor its late scroll changes may undo the incoming page's settings.
  it("follows the newest page while an older one is still shown", () => {
    const home = createPageSky();
    const hideHome = home.show();
    const work = createPageSky();
    work.setDim(1);
    work.setReached(4, true);
    const hideWork = work.show();
    home.setReached(9, true);
    home.setReflectionOnly(true);
    expect(sky).toMatchObject({ dim: 1, targetNight: 4, reflectionOnly: 0 });
    hideHome();
    expect(sky).toMatchObject({ dim: 1, targetNight: 4, reflectionOnly: 0 });
    hideWork();
  });

  it("shows the latest night reached, in either scroll direction", () => {
    const home = createPageSky();
    const hide = home.show();
    for (const night of [3, 1, 2]) home.setReached(night, true);
    expect(sky.targetNight).toBe(3);
    home.setReached(3, false);
    expect(sky.targetNight).toBe(2);
    hide();
  });

  it("ends the brighter reflection with the page that asked for it", () => {
    const home = createPageSky();
    const hide = home.show();
    home.setReflectionOnly(true);
    expect(sky.reflectionOnly).toBe(1);
    hide();
    expect(sky.reflectionOnly).toBe(0);
  });
});
