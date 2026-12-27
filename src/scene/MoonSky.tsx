import { Mesh, Program, Renderer, Triangle } from "ogl";
import { useEffect, useRef } from "react";
import { FULL_NIGHT, terminator } from "@/lib/moon.ts";
import { reducedMotion } from "@/lib/motion.ts";
import { FRAG, VERT } from "./shader.ts";
import { ease, sky } from "./skyState.ts";

/**
 * The sky: one fixed WebGL canvas that stays mounted for the whole visit.
 * It draws a moon with an accurate phase (same terminator math as lib/moon.ts), stars, and water that reflects them.
 * Scrolling the home page advances the phase, work pages dim the canvas, and the light theme uses a dusk palette.
 * Without WebGL only the CSS `.poster` background shows.
 */

export function MoonSky() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const canvas = document.createElement("canvas");
    const contextAttributes = {
      alpha: false,
      antialias: false,
      // One triangle, no depth test: a depth buffer would be tens of MB of VRAM cleared every frame for nothing.
      // The COLOR clear stays — on tiled mobile GPUs it is what lets the driver skip loading the previous frame back into tile memory.
      depth: false,
      // Software rasterizers (SwiftShader, llvmpipe: headless CI, VMs without a GPU) would use up the main thread rendering this every frame, so those machines get the static `.poster` background.
      // Tests that need the canvas opt back in with ?gl.
      failIfMajorPerformanceCaveat: !new URLSearchParams(location.search).has(
        "gl",
      ),
    };
    // Check for a context here, before creating the renderer: OGL logs a console error for a canvas with no WebGL, and falling back to the CSS `.poster` background is not an error.
    if (
      !canvas.getContext("webgl2", contextAttributes) &&
      !canvas.getContext("webgl", contextAttributes)
    )
      return;
    const renderer = new Renderer({
      canvas,
      dpr: Math.min(window.devicePixelRatio, 1.75),
      ...contextAttributes,
    });
    const gl = renderer.gl;
    el.appendChild(gl.canvas);

    const uniforms = {
      uRes: { value: [1, 1] as [number, number] },
      uTime: { value: 0 },
      uPhase: { value: 1 },
      uMoon: { value: [0.64, 0.56] as [number, number] },
      uLightTheme: { value: 0 },
      uDawn: { value: 0 },
      uReflectionOnly: { value: 0 },
      uDim: { value: 0 },
    };
    const program = new Program(gl, { vertex: VERT, fragment: FRAG, uniforms });
    // If this driver fails to link the shader, fall back to the `.poster` background instead of breaking the page.
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) {
      gl.canvas.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });

    const reduced = reducedMotion();

    // Both of these are layout reads, and both only change when something resizes — measured here rather than in the frame loop, where they cost a forced style-and-layout flush sixty times a second.
    let aspect = 1;
    let scrollRange = 0;
    const measure = () => {
      aspect = el.clientWidth / Math.max(el.clientHeight, 1);
      scrollRange = document.documentElement.scrollHeight - window.innerHeight;
    };
    // `stale`: the canvas no longer matches the uniforms.
    // A frame with no change is not drawn again; with reduced motion that is nearly every frame.
    let stale = true;
    const set = <K extends PropertyKey>(
      on: Record<K, number>,
      key: K,
      value: number,
    ) => {
      if (on[key] === value) return;
      on[key] = value;
      stale = true;
    };
    const draw = () => {
      renderer.render({ scene: mesh });
      stale = false;
    };
    const size = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      uniforms.uRes.value = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      stale = true; // sizing a canvas clears it
    };
    const resize = () => {
      size();
      measure();
      // Observers run after this frame's draw: without a draw of its own, the frame would show the cleared canvas.
      draw();
    };
    resize();

    // The canvas fades in over the static `.poster` background once, at the start of the visit.
    // The host is hidden by its class from first paint, not here: hiding it here would itself be transitioned and show the canvas while it faded out.
    // The frame loop reveals it after the first drawn frame, because a canvas shown before that is black.
    if (!reduced.matches)
      el.style.transition = "opacity 1.8s cubic-bezier(0.16, 1, 0.3, 1)";
    let shown = false;
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    // The document's height changes without the canvas changing size: covers decode, entrance animations finish, a route replaces the whole page.
    const docRo = new ResizeObserver(measure);
    docRo.observe(document.body);

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let reflectionOnly = 0;
    let dim = 0;
    let night = 1;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      // Reduced motion: the wave and star time stops and values jump to their targets, but the moon still shows the phase for the current scroll position.
      const still = reduced.matches;

      const y = window.scrollY;
      const progress = scrollRange > 0 ? y / scrollRange : 0;
      // The water animates on elapsed time only, never on scroll: waves that follow the scroll wheel look like a screen effect, not water.
      if (!still) time += dt;

      night = still ? sky.targetNight : ease(night, sky.targetNight, 3.0, dt);
      sky.lightTheme = still
        ? sky.targetLightTheme
        : ease(sky.lightTheme, sky.targetLightTheme, 4.0, dt);
      reflectionOnly = still
        ? sky.reflectionOnly
        : ease(reflectionOnly, sky.reflectionOnly, 2.2, dt);
      dim = still ? sky.dim : ease(dim, sky.dim, 4.0, dt);

      const alt = (night - 1) / (FULL_NIGHT - 1);
      set(uniforms.uPhase, "value", terminator(night));
      set(uniforms.uMoon.value, 0, aspect > 1.05 ? 0.66 : 0.5);
      set(uniforms.uMoon.value, 1, 0.52 + 0.32 * alt);
      set(uniforms.uTime, "value", time);
      set(uniforms.uLightTheme, "value", sky.lightTheme);
      set(
        uniforms.uDawn,
        "value",
        progress > 0.84 ? (progress - 0.84) / 0.16 : 0,
      );
      set(uniforms.uReflectionOnly, "value", reflectionOnly);
      set(uniforms.uDim, "value", dim);

      if (stale) draw();
      if (!shown) {
        shown = true;
        el.style.opacity = "1";
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      docRo.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      gl.canvas.remove();
      el.style.opacity = "";
      el.style.transition = "";
    };
  }, []);

  return (
    <div
      ref={host}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 opacity-0"
    />
  );
}
