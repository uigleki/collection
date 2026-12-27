import "react";

declare module "react" {
  /** Interest invokers (HTML): the popover a button or link shows on hover or focus. */
  interface ButtonHTMLAttributes<T> {
    interestfor?: string;
  }
  interface AnchorHTMLAttributes<T> {
    interestfor?: string;
  }
}
