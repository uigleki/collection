/** Draws the sky off the main thread: a busy page cannot make it stutter, and it cannot delay a tap or a scroll. */
import { FRAG, VERT } from "../src/scene/shader.ts";
import { ease } from "../src/scene/skyState.ts";
import type { SkyState } from "./shell.ts";

declare const __FULL_NIGHT__: number;

interface Size {
  width: number;
  height: number;
  dpr: number;
}
let state: SkyState;
let size: Size;
let resized = true;
/** Lowered while the device cannot keep up. */
let quality = 1;

function start(
  canvas: OffscreenCanvas,
  software: boolean,
  resume?: { time: number; night: number },
): boolean {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: !software,
  }) as WebGL2RenderingContext | null;
  if (!gl) return false;
  // Not every browser honors failIfMajorPerformanceCaveat in a worker. Without a GPU the still background is better.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  if (!software && /swiftshader|llvmpipe|software/i.test(gpu)) return false;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return false;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    res: at("uRes"),
    time: at("uTime"),
    phase: at("uPhase"),
    moon: at("uMoon"),
    light: at("uLightTheme"),
    dawn: at("uDawn"),
    reflection: at("uReflectionOnly"),
    dim: at("uDim"),
  };

  const now = {
    night: resume?.night ?? 1,
    light: state.light,
    dim: 0,
    reflection: 0,
  };
  if (resume) now.dim = state.dim;
  let time = resume?.time ?? 0;
  let last = performance.now();
  let drawn = "";
  let shown = false;
  let slow = 0;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const gap = t - last;
    // The sea is slow: on a 120 Hz screen every second frame is enough.
    if (gap < 12) return;
    last = t;
    const dt = Math.min(gap / 1000, 0.1);
    slow = gap > 22 && gap < 200 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 40 && quality > 0.5) {
      quality *= 0.8;
      slow = 0;
      resized = true;
    }
    const to = (from: number, target: number, rate: number) =>
      state.reduced ? target : ease(from, target, rate, dt);
    if (!state.reduced) time += dt;
    now.night = to(now.night, state.night, 3);
    now.light = to(now.light, state.light, 4);
    now.reflection = to(now.reflection, state.reflection, 2.2);
    now.dim = to(now.dim, state.dim, 4);
    if (resized) {
      canvas.width = Math.round(size.width * size.dpr * quality);
      canvas.height = Math.round(size.height * size.dpr * quality);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      resized = false;
      drawn = "";
    }
    // Nothing changed: with reduced motion that is nearly every frame.
    const key = `${time} ${now.night} ${now.light} ${now.reflection} ${now.dim} ${state.dawn}`;
    if (key !== drawn) {
      drawn = key;
      const altitude = (now.night - 1) / (__FULL_NIGHT__ - 1);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.phase, Math.cos(Math.PI * altitude));
      gl.uniform2f(
        u.moon,
        size.width / size.height > 1.05 ? 0.66 : 0.5,
        0.52 + 0.32 * altitude,
      );
      gl.uniform1f(u.light, now.light);
      gl.uniform1f(u.dawn, state.dawn);
      gl.uniform1f(u.reflection, now.reflection);
      gl.uniform1f(u.dim, now.dim);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (!shown) {
      shown = true;
      postMessage("shown");
    }
  };
  requestAnimationFrame(frame);
  return true;
}

addEventListener("message", ({ data }) => {
  if (data.state) state = data.state;
  if (data.size) {
    size = data.size;
    resized = true;
  }
  if (data.canvas && !start(data.canvas, data.software, data.resume))
    postMessage("failed");
});
