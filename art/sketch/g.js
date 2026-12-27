// A sketch of the opening: things drift past, and scrolling puts each in its place. The scroll itself is never touched.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!calm) document.documentElement.classList.add("live");
addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const mix = (a, b, p) => a + (b - a) * p;
  const smooth = (x) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * t * (t * (t * 6 - 15) + 10);
  };

  // Each thing drifts until the page is scrolled past its `from`, and is at home by its `to`.
  // `place(i)` says where it is while it drifts, in page coordinates. What stands beside its home (`with`) appears as it lands.
  function settle({ items, from, to, near, place, late }) {
    let homes = [];
    const states = items.map(() => "");
    const runs = items.map(() => []);
    const skip = (i) => items[i].el.closest("[data-open]");
    const clear = (i) => {
      for (const run of runs[i]) run.cancel();
      runs[i] = [];
      items[i].el.style.cssText = items[i].css;
      for (const el of items[i].with) el.style.opacity = "";
    };
    const measure = () => {
      for (const i of items.keys()) {
        clear(i);
        states[i] = "";
      }
      homes = items.map(({ el }) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.left + scrollX,
          y: r.top + scrollY,
          w: r.width,
          h: r.height,
        };
      });
      return homes;
    };
    const share = (i, s) => (s - from(i)) / (to(i) - from(i));
    const at = (i, s) => {
      const p = smooth((share(i, s) - late(i)) / (1 - late(items.length)));
      const { x, y, k, o } = place(i);
      const h = homes[i];
      return {
        transform: `translate3d(${mix(x - h.x, 0, p)}px, ${mix(y - h.y, 0, p)}px, 0) scale(${mix(k, 1, p)})`,
        opacity: mix(o, 1, p),
      };
    };
    const beside = (i, s) => smooth((share(i, s) - 0.4) / 0.55);
    const draw = (i, s) => {
      Object.assign(items[i].el.style, at(i, s));
      for (const el of items[i].with) el.style.opacity = beside(i, s);
    };
    const fly = (i) => {
      const max = root.scrollHeight - innerHeight;
      if (!("ScrollTimeline" in window) || to(i) > max) return;
      const timeline = new ScrollTimeline({ source: root, axis: "block" });
      const frames = (make) => {
        const list = [];
        for (let n = 0; n <= 24; n++) {
          const s = mix(from(i), to(i), n / 24);
          list.push({ ...make(s), offset: s / max });
        }
        if (list[0].offset > 0) list.unshift({ ...list[0], offset: 0 });
        list.push({ ...list.at(-1), offset: 1 });
        return list;
      };
      runs[i] = [
        items[i].el.animate(
          frames((s) => at(i, s)),
          { timeline, fill: "both" },
        ),
        ...items[i].with.map((el) =>
          el.animate(
            frames((s) => ({ opacity: beside(i, s) })),
            { timeline, fill: "both" },
          ),
        ),
      ];
    };
    const update = () => {
      const s = scrollY;
      for (const i of items.keys()) {
        if (skip(i)) {
          if (states[i] !== "open") clear(i);
          states[i] = "open";
          continue;
        }
        const next =
          s >= to(i)
            ? "home"
            : s > from(i)
              ? "fly"
              : near(i)
                ? "drift"
                : "wait";
        if (next !== states[i]) {
          clear(i);
          states[i] = next;
          if (next === "fly") fly(i);
          if (next === "wait") draw(i, s);
        }
        if (next === "drift" || (next === "fly" && !runs[i].length)) draw(i, s);
      }
    };
    return { measure, update, states };
  }

  // ---- the covers -------------------------------------------------------------

  const rows = [...document.querySelectorAll("[data-row]")];
  const thumbs = rows.map((r) => r.querySelector(".thumb"));
  const first = document.querySelector(".first");
  const band = {
    d: 0,
    v: 0,
    held: false,
    over: false,
    h: 0,
    top: 0,
    starts: [],
    length: 0,
  };
  const ratios = thumbs.map((t) =>
    Number(
      getComputedStyle(t.querySelector(".box")).getPropertyValue("--ratio"),
    ),
  );
  let widths = [];
  const SLOW = -26;
  const covers = settle({
    items: rows.map((row) => {
      const el = row.querySelector(".thumb");
      const heading = row.previousElementSibling
        ? []
        : [row.closest(".kind").querySelector("h2")];
      return {
        el,
        css: el.style.cssText,
        with: [
          row.querySelector(".title"),
          row.querySelector(".line"),
          ...heading,
        ],
      };
    }),
    from: () => 0,
    to: () => innerHeight * 0.5,
    near: () => true,
    late: (i) => (i / thumbs.length) * 0.25,
    place: (i) => {
      const wide = ratios[i] * band.h;
      const x = band.starts[i] + band.d + band.lead;
      const turn = band.length;
      return {
        x: ((((x + wide) % turn) + turn) % turn) - wide,
        y: band.top,
        k: wide / widths[i],
        o: 1,
      };
    },
  });
  const sizeBand = () => {
    widths = thumbs.map((t) => t.offsetWidth);
    // The row takes what the first screen has left under the words.
    const text =
      first.querySelector("p").getBoundingClientRect().bottom + scrollY;
    const room = innerHeight - text;
    band.h = Math.min(room - 72, innerHeight * 0.56);
    band.top = text + (room - band.h) * 0.52;
    const gap = innerWidth < 900 ? 14 : 24;
    let x = 0;
    band.starts = ratios.map((ratio) => {
      const at = x;
      x += ratio * band.h + gap;
      return at;
    });
    band.length = x;
    band.lead = Number.parseFloat(getComputedStyle(first).paddingLeft);
  };

  // ---- the songs' lines ---------------------------------------------------------

  // Every row of the list is a lane. Below, the lines drift by; as a row comes up to where it is read, its line glides into its place.
  const music = document.querySelector(".music");
  const lines = [...music.querySelectorAll("em")];
  let lanes = [];
  let still = false;
  let hover = false;
  const songs = settle({
    items: lines.map((el) => ({
      el,
      css: "",
      with: [...el.parentElement.querySelectorAll("span, small")],
    })),
    from: (i) => lanes[i].y - innerHeight * 0.68,
    to: (i) =>
      Math.min(
        lanes[i].y - innerHeight * 0.42,
        root.scrollHeight - innerHeight,
      ),
    near: (i) =>
      Math.abs(lanes[i].y - scrollY - innerHeight / 2) < innerHeight * 0.75,
    late: () => 0,
    place: (i) => {
      const { x, d, y, k, o, wide, turn } = lanes[i];
      return { x: ((((x + d + wide) % turn) + turn) % turn) - wide, y, k, o };
    },
  });
  const layLanes = (homes) => {
    const rowsAt = lines.map((el) =>
      Math.round(el.parentElement.getBoundingClientRect().top + scrollY),
    );
    const tops = [...new Set(rowsAt)].sort((a, b) => a - b);
    const most = innerWidth < 900 ? 2.1 : 2.7;
    lanes = homes.map((h, i) => {
      const row = tops.indexOf(rowsAt[i]);
      const right = h.x > innerWidth / 2 ? 1 : 0;
      // Near lines are large and quick, far ones small, faint and slow.
      const near = [0.35, 0.9, 0.12, 0.65, 1, 0.25, 0.75, 0][row % 8];
      const k = mix(1.15, most, near);
      const sharing = homes.filter((_, n) => rowsAt[n] === rowsAt[i]);
      const longest = Math.max(...sharing.map((o) => o.w)) * k;
      const pair = sharing.length;
      const turn = Math.max(innerWidth + longest + 40, (longest + 90) * pair);
      return {
        k,
        o: mix(0.4, 1, near),
        v: -mix(18, 58, near),
        d: lanes[i]?.d ?? 0,
        x: ((row * 0.37 + right * 0.5) % 1) * turn,
        y: rowsAt[i] + 32 - k * h.h * 0.5,
        wide: h.w * k,
        turn,
      };
    });
  };

  function measure() {
    covers.measure();
    sizeBand();
    layLanes(songs.measure());
  }
  const update = () => {
    covers.update();
    songs.update();
  };
  if (!calm) {
    measure();
    document.fonts.ready.then(measure);
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (scrollY <= 0 && !band.held) {
        const goal = band.over ? 0 : SLOW;
        band.v = goal + (band.v - goal) * Math.exp(-dt * 2.6);
        band.d += band.v * dt;
      }
      if (!still && !hover)
        for (const [i, lane] of lanes.entries())
          if (songs.states[i] === "drift") lane.d += lane.v * dt;
      update();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    let width = innerWidth;
    addEventListener("resize", () => {
      if (innerWidth !== width) measure();
      width = innerWidth;
    });
  }

  // ---- a finger or a mouse on what drifts -----------------------------------------

  const onBand = (e) =>
    !calm &&
    scrollY <= 0 &&
    e.clientY > band.top &&
    e.clientY < band.top + band.h;
  const onStage = (e) =>
    !calm &&
    lanes.length > 0 &&
    e.clientY > innerHeight * 0.4 &&
    e.clientY + scrollY > lanes[0].y;
  let grab = null;
  let moved = false;
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      band.over = onBand(e);
      hover = onStage(e);
    }
    if (!grab) return;
    const dx = e.clientX - grab.x;
    if (Math.abs(e.clientX - grab.start) > 8) moved = true;
    if (moved) band.d += dx;
    const dt = Math.max(1, e.timeStamp - grab.t) / 1000;
    band.v = mix(band.v, dx / dt, 0.6);
    grab = { ...grab, x: e.clientX, t: e.timeStamp };
  });
  addEventListener("pointerdown", (e) => {
    moved = false;
    if (!onBand(e)) return;
    grab = { x: e.clientX, start: e.clientX, t: e.timeStamp };
    band.held = true;
    band.v = 0;
  });
  const drop = () => {
    grab = null;
    band.held = false;
  };
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", drop);
  document.addEventListener("dragstart", (e) => e.preventDefault());

  // ---- opening a work where it is ---------------------------------------------------

  const home = rows[0].querySelector(".title").href;
  const base = new URL(home.includes("works/") ? ".." : ".", home).pathname;
  const link = (row) => row.querySelector(".title");
  const show = (row, open) => {
    row.toggleAttribute("data-open", open);
    link(row).href = open ? base : `${base}works/${row.dataset.row}`;
  };
  let from = 0;
  let back = 0;
  const opened = () => rows.find((r) => "open" in r.dataset);
  if (opened())
    scrollTo(0, opened().getBoundingClientRect().top + scrollY - 24);
  const run = (change) => {
    if (calm || !document.startViewTransition) {
      change();
      return Promise.resolve();
    }
    return document.startViewTransition(change).finished;
  };
  const place = (row, top) => {
    scrollBy({
      top: row.getBoundingClientRect().top - top,
      behavior: "instant",
    });
    if (calm) return;
    measure();
    update();
  };
  const toggle = (row) => {
    const open = !("open" in row.dataset);
    run(() => {
      const top = row.getBoundingClientRect().top;
      const y = scrollY;
      for (const r of rows) if (r !== row) show(r, false);
      show(row, open);
      if (open) {
        from = top;
        back = y;
        place(row, 24);
      } else {
        place(row, from || top);
        if (back < innerHeight) scrollTo({ top: back, behavior: "instant" });
        if (!calm) update();
      }
      history.replaceState(
        null,
        "",
        open ? `${base}works/${row.dataset.row}` : base,
      );
    });
  };
  const SLIDE = { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
  // The open work leaves the way the finger goes and the next one follows it in, both from where the finger left them.
  const step = (row, by, dragged = 0) => {
    const next = rows[rows.indexOf(row) + by];
    if (!next) return false;
    row.style.translate = "";
    const top = row.getBoundingClientRect().top;
    const copy = row.cloneNode(true);
    for (const el of copy.children) el.style.viewTransitionName = "none";
    const leaving = document.createElement("section");
    leaving.className = "kind leaving";
    leaving.inert = true;
    leaving.append(document.createElement("ol"));
    leaving.firstChild.append(copy);
    leaving.style.top = `${top}px`;
    show(row, false);
    show(next, true);
    place(next, Math.max(top, 24));
    history.replaceState(null, "", `${base}works/${next.dataset.row}`);
    if (calm) return true;
    document.querySelector("[data-layer]").append(leaving);
    leaving.animate(
      { translate: [`${dragged}px 0`, `${-by * innerWidth}px 0`] },
      { ...SLIDE, fill: "forwards" },
    ).onfinish = () => leaving.remove();
    next.animate(
      { translate: [`${dragged + by * innerWidth}px 0`, "0 0"] },
      SLIDE,
    );
    return true;
  };
  document.addEventListener("click", (e) => {
    if (moved) return e.preventDefault();
    if (onStage(e)) still = !still;
    const row = e.target.closest("[data-row]");
    if (!row || !e.target.closest(".title, .thumb, .line")) return;
    e.preventDefault();
    toggle(row);
  });
  addEventListener("keydown", (e) => {
    const row = opened();
    if (!row) return;
    if (e.key === "ArrowRight") step(row, 1);
    if (e.key === "ArrowLeft") step(row, -1);
    if (e.key === "Escape") toggle(row);
  });
  let swipe = null;
  addEventListener("pointerdown", (e) => {
    const row = e.target.closest?.("[data-open]");
    swipe =
      row && e.pointerType === "touch"
        ? { row, x: e.clientX, y: e.clientY, t: e.timeStamp, ours: false }
        : null;
  });
  addEventListener("pointermove", (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    if (
      !swipe.ours &&
      Math.abs(dx) > 10 &&
      Math.abs(dx) > Math.abs(e.clientY - swipe.y)
    )
      swipe.ours = true;
    if (!swipe.ours) return;
    moved = true;
    const more = rows[rows.indexOf(swipe.row) + (dx < 0 ? 1 : -1)];
    swipe.row.style.translate = `${more ? dx : dx * 0.25}px 0`;
  });
  const release = (e) => {
    if (!swipe?.ours) return;
    const { row, x, t } = swipe;
    swipe = null;
    const dx = e.clientX - x;
    const far = dx + (dx / Math.max(1, e.timeStamp - t)) * 180;
    if (
      e.type === "pointerup" &&
      Math.abs(far) > innerWidth * 0.35 &&
      step(row, far < 0 ? 1 : -1, dx)
    )
      return;
    row.animate([{ translate: `${dx}px 0` }, { translate: "0 0" }], {
      duration: 380,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
    row.style.translate = "";
  };
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);
});
