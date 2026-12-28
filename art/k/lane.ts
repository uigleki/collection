/** What drifts sideways on its own, and can be held, pulled and thrown. */
const FASTEST = 3200;

export class Lane {
  x: number;
  v: number;
  readonly length: number;
  readonly #pace: number;
  /** What its speed fades to, and how fast. */
  #to: number;
  #fade = 2;

  constructor(x: number, pace: number, length: number) {
    this.x = x;
    this.v = pace;
    this.#pace = pace;
    this.#to = pace;
    this.length = length;
  }
  step(dt: number) {
    const e = Math.exp(-this.#fade * dt);
    const over = this.v - this.#to;
    this.x += this.#to * dt + (over / this.#fade) * (1 - e);
    this.v = this.#to + over * e;
  }
  /** How often something at `x` has gone round, if it goes round once it is `out` past the left edge. */
  round(x: number, out: number) {
    return -Math.floor((x + out) / this.length);
  }
  get handle() {
    return {
      now: (): [number, number] => [this.x, this.v],
      hold: () => {
        this.#to = 0;
        this.#fade = 14;
      },
      place: (x: number) => {
        this.x = x;
        this.v = 0;
      },
      coast: (v?: number) => {
        if (v !== undefined) this.v = Math.max(-FASTEST, Math.min(FASTEST, v));
        this.#to = this.#pace;
        this.#fade = 2;
      },
    };
  }
}
