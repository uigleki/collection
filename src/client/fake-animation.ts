/** An element that only keeps the animation it was last given, for unit tests: they set its time themselves. */
export function animated() {
  const el = {
    style: { transform: "" },
    frames: [] as Keyframe[],
    timing: {} as KeyframeAnimationOptions,
    animation: null as Animation | null,
    animate(frames: Keyframe[], timing: KeyframeAnimationOptions) {
      const animation = {
        currentTime: 0,
        onfinish: null,
        cancel() {
          if (el.animation === animation) el.animation = null;
        },
      } as unknown as Animation;
      Object.assign(el, { frames, timing, animation });
      return animation;
    },
    /** Goes to a moment of the animation, in ms. At its end it is over. */
    to(ms: number) {
      const { animation, timing } = el;
      if (!animation) return;
      const end = Number(timing.duration) * (timing.iterations ?? 1);
      animation.currentTime = Math.min(ms, end);
      if (ms >= end)
        animation.onfinish?.call(animation, {} as AnimationPlaybackEvent);
    },
  };
  return el;
}
export const asElement = (one: ReturnType<typeof animated>) =>
  one as unknown as HTMLElement;
