import type { HTMLAttributes, ReactNode } from "react";

export interface DividedListProps extends HTMLAttributes<HTMLElement> {
  /** Number of columns on desktop (`lg:`). Defaults to `1`. */
  readonly columns?: 1 | 2;
  /** Underlying semantic list container element. Defaults to `"div"`. */
  readonly as?: "div" | "ul";
  readonly children: ReactNode;
}

/**
 * Editorial flat list with subtle top-border row delineators (`border-t-2 border-neutral-100`),
 * matching the Past Sessions list style without heavy black header rules or nested boxes.
 */
export function DividedList({
  columns = 1,
  as = "div",
  className = "",
  children,
  ...rest
}: DividedListProps) {
  const layoutClass = columns === 2 ? "grid grid-cols-1 lg:grid-cols-2 lg:gap-x-6" : "flex flex-col";
  const combined = className ? `${layoutClass} ${className}` : layoutClass;

  if (as === "ul") {
    return (
      <ul className={combined} {...rest}>
        {children}
      </ul>
    );
  }

  return (
    <div className={combined} {...rest}>
      {children}
    </div>
  );
}

export interface DividedListRowProps extends HTMLAttributes<HTMLElement> {
  /** Underlying semantic row element. Defaults to `"div"`. */
  readonly as?: "div" | "li" | "article";
  readonly children: ReactNode;
}

export function DividedListRow({
  as = "div",
  className = "",
  children,
  ...rest
}: DividedListRowProps) {
  const hasCustomVerticalPadding = /(?:^|\s)(?:[a-z-]+:)?(?:p|py|pt|pb)-/.test(className);
  const baseClass = hasCustomVerticalPadding
    ? "border-t-2 border-neutral-100"
    : "border-t-2 border-neutral-100 py-3";
  const combined = className ? `${baseClass} ${className}` : baseClass;

  if (as === "li") {
    return (
      <li className={combined} {...rest}>
        {children}
      </li>
    );
  }

  if (as === "article") {
    return (
      <article className={combined} {...rest}>
        {children}
      </article>
    );
  }

  return (
    <div className={combined} {...rest}>
      {children}
    </div>
  );
}
