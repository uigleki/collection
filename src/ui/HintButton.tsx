import { type MouseEvent, type ReactNode, useId } from "react";
import { Link } from "react-router";
import { prefetch } from "@/lib/prefetch.ts";

/** Where the hint sits: beside the control, toward the page's middle. */
type HintPlacement =
  "top-left" | "top-right" | "bottom-right" | "middle-left" | "middle-right";

/**
 * A fixed, round icon button (.icon-button) whose label is shown as a hint next to it on hover or keyboard focus.
 * The hint is a `popover="hint"` opened by the button's `interestfor`, so the browser shows it, keeps it open while the pointer is over it, and closes it on Escape; where interest invokers are unsupported, src/lib/interest.ts does the same.
 * The hint is also the button's accessible name, so its text is the label.
 * With `to` it is a link of the same look, for a control that goes to another page: a link works before the page's script has run.
 */
export function HintButton({
  hint,
  placement,
  icon,
  to,
  onClick,
  inert,
  className = "",
}: {
  hint: ReactNode;
  placement: HintPlacement;
  icon: ReactNode;
  to?: string;
  onClick: (e: MouseEvent) => void;
  inert?: boolean;
  className?: string;
}) {
  const id = useId();
  const props = {
    onClick,
    "aria-labelledby": id,
    interestfor: id,
    inert,
    className: `icon-button ${className}`,
  };
  return (
    <>
      {to === undefined ? (
        <button type="button" {...props}>
          {icon}
        </button>
      ) : (
        <Link to={to} prefetch={prefetch} {...props}>
          {icon}
        </Link>
      )}
      <span id={id} popover="hint" className={`hint hint-${placement}`}>
        {hint}
      </span>
    </>
  );
}
