import { expect, ready, test } from "./helpers.ts";

test("diagnosis", async ({ page, browserName }) => {
  test.skip(browserName !== "firefox");
  const log: string[] = [];
  const state = async (name: string) =>
    log.push(
      `${name}: ${await page.evaluate(() => JSON.stringify([location.hash, navigation.currentEntry?.index, navigation.entries().map((e) => new URL(e.url ?? "").hash), Math.round(scrollY), document.activeElement?.getAttribute("href") ?? document.activeElement?.id ?? document.activeElement?.tagName]))}`,
    );
  await page.goto("/");
  await ready(page);
  await page.locator('.covers a[href="#kantoku"]').focus();
  await page.keyboard.press("Tab");
  await state("tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  await state("quick");
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const name = (el: unknown) =>
      el instanceof Element ? `${el.tagName}#${el.id}${el.getAttribute("href") ?? ""}` : String(el);
    const t = performance.now();
    const say = (what: string) => seen.push(`${Math.round(performance.now() - t)} ${what} -> ${name(document.activeElement)}`);
    for (const type of ["focusin", "focusout"]) document.addEventListener(type, (e) => say(`${type} ${name(e.target)} rel ${name((e as FocusEvent).relatedTarget)}`), true);
    for (const type of ["navigate", "navigatesuccess", "navigateerror", "currententrychange"]) navigation.addEventListener(type, () => say(type));
    addEventListener("popstate", () => say("popstate"));
    addEventListener("hashchange", () => say("hashchange"));
    let last: Element | null = null;
    const look = () => { if (document.activeElement !== last) say("frame"); last = document.activeElement; requestAnimationFrame(look); };
    look();
  });
  await page.goForward();
  await page.waitForTimeout(1200);
  await state("forward");
  log.push(...(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)));
  expect(log.join("\n")).toBe("");
});
