/** Only on the bench: the versions to choose from, switched on the page itself. */
const root = document.documentElement;

const CHOICES = {
  songs: ["点歌", ["没反应（现在）", "去 YouTube 找", "复制歌名"]],
  up: ["回开头", ["没有（现在）", "往回滑时出现", "一直在"]],
  heads: ["分类名", ["现在", "都大", "都小"]],
} as const;

export function trying(top: (row?: HTMLElement) => void) {
  const bar = document.createElement("div");
  bar.className = "trying";
  for (const [name, [title, versions]] of Object.entries(CHOICES)) {
    const key = `try-${name}`;
    const now = () => Number(sessionStorage.getItem(key) ?? 0);
    const button = document.createElement("button");
    button.type = "button";
    const show = () => {
      root.dataset[name] = String(now());
      button.textContent = `${title}：${versions[now()] ?? ""}`;
    };
    button.addEventListener("click", () => {
      sessionStorage.setItem(key, String((now() + 1) % versions.length));
      show();
    });
    show();
    bar.append(button);
  }
  const up = document.createElement("button");
  up.type = "button";
  up.className = "round up";
  up.setAttribute("aria-label", "Back to the start");
  up.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 14.5 12 8l6.5 6.5"/></svg>';
  up.addEventListener("click", () => top());
  document.body.append(up, bar);
  const place = () =>
    root.toggleAttribute(
      "data-below",
      scrollY > innerHeight &&
        document.querySelector("[data-home]:not([data-out] *)") !== null,
    );
  addEventListener("scroll", place, { passive: true });
  place();

  document.addEventListener("click", ({ target }) => {
    const song = (target as Element).closest<HTMLElement>(".songs li");
    const words = song?.querySelector<HTMLElement>(".song");
    const text = words?.textContent ?? "";
    if (!song || !text) return;
    if (root.dataset.songs === "1")
      open(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(text)}`,
        "_blank",
        "noopener",
      );
    if (root.dataset.songs === "2")
      navigator.clipboard.writeText(text).then(() => {
        song.dataset.copied = "";
        setTimeout(() => delete song.dataset.copied, 1200);
      });
  });
}
