/**
 * Draws the ground: the picture on the page, large and without any detail, in three copies that turn over each other, twisted here and there. It is how Apple moves an album's cover behind the lyrics.
 *
 * Nothing in it is sharp, so it is worked out for few points and only then drawn over the whole screen. What was there before is not faded over: it is stirred, and takes on the new colors in one place sooner than in another. So the ground can change its mind at any time.
 */

/** The longer side of what is worked out. */
const POINTS = 144;
/** Frames a second while nothing happens: it moves too slowly for more. */
const IDLE = 30;

const VERTEX = `#version 300 es
in vec2 at;
out vec2 uv;
void main() {
  uv = at * 0.5 + 0.5;
  gl_Position = vec4(at, 0, 1);
}`;

const FIELD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D before, sheet;
uniform vec2 screen, grid, tiles;
uniform float time, step_, stir, calm, side, pace, since, fresh, part;

mat2 turn(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}
// One picture of the sheet, reflected at its edges, with smooth steps between its few pixels.
vec3 art(float n, vec2 p) {
  p = (1.0 - abs(fract(p * 0.5) * 2.0 - 1.0)) * 31.0 + 0.5;
  vec2 i = floor(p - 0.5) + 0.5, f = p - i;
  vec2 g = f * f * (3.0 - 2.0 * f);
  vec2 q = clamp(i + mix(f, g, 0.5), 0.5, 31.5);
  vec2 origin = vec2(mod(n, grid.x), floor(n / grid.x)) * 32.0;
  vec3 c = texture(sheet, (origin + q) / (grid * 32.0)).rgb;
  return c * c;
}
vec2 twist(vec2 p, vec2 center, float radius, float angle) {
  p -= center;
  float d = max(0.0, 1.0 - length(p) / radius);
  return turn(d * d * angle) * p + center;
}
vec3 flow(float n, vec2 p) {
  float t = time;
  vec2 q = p;
  q += 0.07 * vec2(sin(q.y * 5.1 + t * 0.31), cos(q.x * 4.3 - t * 0.27));
  q += 0.05 * vec2(cos(q.y * 7.7 - t * 0.23), sin(q.x * 8.3 + t * 0.19));
  float a = mix(2.6, 0.5, calm);
  q = twist(q, vec2(0.17 * sin(t * 0.13), 0.24 * cos(t * 0.11)), 0.5, a * sin(t * 0.09 + 1.0));
  q = twist(q, vec2(-0.2 * cos(t * 0.1), -0.26 * sin(t * 0.12)), 0.42, -a);
  float slow = 1.0 - calm;
  vec3 c = art(n, turn(0.05 * t * slow) * q * 1.05 + 0.5);
  vec2 b = q - 0.24 * vec2(cos(t * 0.083), sin(t * 0.107));
  c = mix(c, art(n, turn(-0.07 * t) * b * 1.7 + 0.5), (1.0 - smoothstep(0.08, 0.42, length(b))) * 0.85 * slow);
  b = q + 0.3 * vec2(sin(t * 0.071 + 0.6), cos(t * 0.093));
  return mix(c, art(n, turn(0.11 * t) * b * 2.6 + 0.5), (1.0 - smoothstep(0.05, 0.32, length(b))) * 0.8 * slow);
}
// How far a color is from grey, on the screen.
float depth(vec3 c) {
  c = sqrt(max(c, 0.0));
  return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
}
void main() {
  vec2 p = vec2(uv.x - 0.5, 0.5 - uv.y) * screen / max(screen.x, screen.y);
  // Round and round, and nowhere does it well up or run off.
  vec2 v = vec2(cos(p.y * 9.0 + time * 0.7) + 0.6 * cos(p.y * 17.0 - p.x * 5.0), sin(p.x * 8.0 - time * 0.6) + 0.6 * sin(p.x * 15.0 + p.y * 4.0));
  vec4 old = texture(before, uv - v * stir * step_);
  vec3 now = flow(tiles.x, p);
  if (part > 0.0) now = mix(now, flow(tiles.y, p), part);
  // The side the reader comes from takes the color first, and not along a line.
  // Each place waits for its turn and then changes quickly: two colors half mixed, all over the screen, would be a third one that belongs to neither.
  float first = 0.5 + 0.55 * side * (0.5 - uv.y) * 2.0 + 0.3 * sin(p.x * 6.0 + 2.0 * sin(p.y * 5.0 + time * 0.4));
  float come = smoothstep(0.0, 0.35, since * pace - 0.9 * (1.0 - clamp(first, 0.0, 1.0)));
  float k = fresh > 0.0 ? 1.0 : 1.0 - exp(-step_ * (0.4 + 9.0 * come));
  color = mix(old, vec4(now, depth(now)), k);
}`;

const SCREEN = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D field;
uniform vec2 size;
void main() {
  // Four looks between the points make a curve of what would be corners.
  vec2 p = uv * size, i = floor(p), f = p - i - 0.5;
  vec2 m = (0.75 - f * f) / 2.0;
  vec2 a = 0.5 * (0.5 - f) * (0.5 - f) + m, b = 0.5 * (0.5 + f) * (0.5 + f) + m;
  vec2 l = (i - 0.5 + m / a) / size, r = (i + 1.5 - m / b) / size;
  vec4 c = a.y * (a.x * texture(field, l) + b.x * texture(field, vec2(r.x, l.y)))
    + b.y * (a.x * texture(field, vec2(l.x, r.y)) + b.x * texture(field, r));
  // Two colors from opposite sides of the wheel meet in grey. So what they had of color is carried along, and what the mix has lost of it is given back.
  vec3 s = sqrt(max(c.rgb, 0.0));
  float has = max(s.r, max(s.g, s.b)) - min(s.r, min(s.g, s.b));
  float grey = dot(s, vec3(0.3, 0.59, 0.11));
  s = grey + (s - grey) * clamp(c.a / max(has, 0.001), 1.0, 1.5);
  // Grain too fine to be seen, or the 256 steps of a screen show as bands.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color = vec4(s + (grain - 0.5) / 160.0, 1);
}`;

/** How soon another light is there, and how much it stirs the one before. */
const PACES = {
  usual: { pace: 3.2, push: 1 },
  slow: { pace: 2.4, push: 0.35 },
  /** Over several seconds: somebody is reading on it, and notices it only afterwards. ground.css has it too. */
  reading: { pace: 0.32, push: 0.12 },
};
export type Pace = keyof typeof PACES;

/** What it can be told. */
export interface Order {
  /** A picture of the sheet; at once, or taking its time. */
  to?: {
    n: number;
    at?: boolean;
    up?: boolean;
    calm?: boolean;
    pace: Pace;
  };
  /** Between two pictures, as far as the finger has gone. */
  mix?: { from: number; to: number; part: number };
  size?: { width: number; height: number };
  sheet?: ImageBitmap;
  seen?: boolean;
  /** It takes on other colors, but nothing in it moves. */
  paused?: boolean;
  /** It slows down until it stands, or goes on from there. */
  resting?: boolean;
}

/** Null where it cannot be drawn well. */
export function start(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  columns: number,
  anyway: boolean,
  shown: () => void,
  lost: () => void,
): ((order: Order) => void) | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: !anyway,
  }) as WebGL2RenderingContext | null;
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  if (!anyway && /swiftshader|llvmpipe|software/i.test(gpu)) return null;
  canvas.addEventListener("webglcontextlost", lost);
  // Colors that change this slowly need finer steps than a picture has.
  if (
    !gl.getExtension("EXT_color_buffer_float") &&
    !gl.getExtension("EXT_color_buffer_half_float")
  )
    return null;

  const program = (source: string) => {
    const one = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(one, shader);
    }
    gl.bindAttribLocation(one, 0, "at");
    gl.linkProgram(one);
    return gl.getProgramParameter(one, gl.LINK_STATUS) ? one : null;
  };
  const [field, screen] = [program(FIELD), program(SCREEN)];
  if (!field || !screen) return null;
  const places = <Name extends string>(one: WebGLProgram, ...names: Name[]) =>
    Object.fromEntries(
      names.map((name) => [name, gl.getUniformLocation(one, name)]),
    ) as Record<Name, WebGLUniformLocation | null>;
  const u = places(
    field,
    "before",
    "sheet",
    "screen",
    "grid",
    "tiles",
    "time",
    "step_",
    "stir",
    "calm",
    "side",
    "pace",
    "since",
    "fresh",
    "part",
  );
  const s = places(screen, "field", "size");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const texture = () => {
    const one = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, one);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR);
    return one;
  };
  const sheet = texture();
  const fields = [0, 1].map(() => ({
    texture: texture(),
    buffer: gl.createFramebuffer(),
  }));
  let [w, h] = [0, 0];
  let rows = 0;
  let size = { width: 0, height: 0 };
  let resized = false;
  let seen = true;
  let paused = false;
  let resting = false;
  /** How much of its own pace it has: at rest none. */
  let going = 1;
  /** Seconds since it was told anything. */
  let quiet = 0;
  /** Seconds since it was given another light. */
  let since = 0;
  /** What it is told to be, and whether it still has to become it. */
  const want = { a: -1, b: -1, part: 0, side: 1, pace: 3.2, calm: 0 };
  let calm = 0;
  let fresh = true;
  /** How much it is stirred at the moment: every change starts it, and it dies away. */
  let stir = 0;
  let push = 0;
  // It never begins at a moment when all is straight.
  let time = 40;
  let last = 0;
  let frame = 0;
  let told = false;
  /** Frames it was late with. A device that cannot do this is better off with the still picture. */
  let late = 0;

  const resize = () => {
    resized = false;
    canvas.width = size.width;
    canvas.height = size.height;
    const long = Math.max(size.width, size.height, 1);
    const [nw, nh] = [size.width, size.height].map((v) =>
      Math.max(8, Math.round((v / long) * POINTS)),
    ) as [number, number];
    if (nw === w && nh === h) return;
    [w, h] = [nw, nh];
    for (const { texture, buffer } of fields) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16F,
        w,
        h,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0,
      );
    }
    fresh = true;
  };
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const gap = now - last;
    if (stir < 0.02 && !fresh && !resized && gap < 1000 / IDLE - 4) return;
    last = now;
    if (stir > 0.05) late = gap > 40 ? late + 1 : Math.max(0, late - 2);
    if (late > 45 && !anyway) return lost();
    const step = Math.max(0.001, Math.min(gap / 1000, 0.05));
    if (resized) resize();
    quiet += Math.min(gap / 1000, 0.25);
    if ((paused || going === 0) && quiet > 4) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    since += step;
    push *= Math.exp(-step * 2.6);
    stir += (push - stir) * (1 - Math.exp(-step * 9));
    calm += (want.calm - calm) * (fresh ? 1 : 1 - Math.exp(-step * 2.2));
    going += ((resting ? 0 : 1) - going) * (1 - Math.exp(-step * 1.2));
    if (resting && going < 0.01) going = 0;
    if (!paused) time += step * going * (0.8 + 9 * stir * (1 - 0.7 * calm));
    const [from, to] = fields;
    if (!from || !to) return;
    fields.reverse();
    gl.useProgram(field);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.uniform1i(u.before, 0);
    gl.uniform1i(u.sheet, 1);
    gl.uniform2f(u.screen, size.width, size.height);
    gl.uniform2f(u.grid, columns, rows);
    gl.uniform2f(u.tiles, want.a, want.b);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.step_, step);
    gl.uniform1f(u.stir, paused ? 0 : stir * 0.42);
    gl.uniform1f(u.calm, calm);
    gl.uniform1f(u.side, want.side);
    gl.uniform1f(u.pace, want.pace);
    gl.uniform1f(u.since, since);
    gl.uniform1f(u.fresh, fresh ? 1 : 0);
    gl.uniform1f(u.part, want.part);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    fresh = false;
    gl.useProgram(screen);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, size.width, size.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, to.texture);
    gl.uniform1i(s.field, 0);
    gl.uniform2f(s.size, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (told) return;
    told = true;
    shown();
  };
  /** It draws only while there is something to draw and somebody to see it. */
  const wake = () => {
    const can = seen && rows > 0 && size.width > 0 && want.a >= 0;
    if (can && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    } else if (!can && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
  return (order) => {
    const { to, mix, size: next, sheet: image } = order;
    quiet = 0;
    if (to && (to.n !== want.a || want.part > 0 || to.at)) {
      const own = PACES[to.pace];
      if (to.at) fresh = true;
      else push = own.push;
      since = 0;
      Object.assign(want, {
        a: to.n,
        part: 0,
        side: to.up ? -1 : 1,
        calm: to.calm ? 1 : 0,
        pace: own.pace,
      });
    }
    if (mix) {
      Object.assign(want, { a: mix.from, b: mix.to, part: mix.part, pace: 99 });
      push = Math.max(push, 0.4);
    }
    if (next && (next.width !== size.width || next.height !== size.height)) {
      size = next;
      resized = true;
    }
    if (image) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      rows = image.height / 32;
      image.close();
      // Another theme's text cannot be read on this one's colors.
      fresh = true;
    }
    seen = order.seen ?? seen;
    paused = order.paused ?? paused;
    resting = order.resting ?? resting;
    wake();
  };
}
