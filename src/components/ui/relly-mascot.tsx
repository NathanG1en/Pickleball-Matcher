import React from "react";

export type RellyPose =
  | "wave"
  | "peek"
  | "celebrate"
  | "hyped"
  | "training"
  | "tired"
  | "sad"
  | "running"
  | "confused";

export type RellySize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<RellySize, number> = {
  xs: 40,
  sm: 64,
  md: 88,
  lg: 112,
  xl: 144,
};

const SIZE_CLASS: Record<RellySize, string> = {
  xs: "w-10 h-10",
  sm: "w-16 h-16",
  md: "w-[88px] h-[88px]",
  lg: "w-28 h-28",
  xl: "w-36 h-36",
};

export interface RellyMascotProps
  extends Omit<React.ComponentPropsWithRef<"img">, "src" | "width" | "height"> {
  pose: RellyPose;
  size?: RellySize;
  /** Keep empty string for decorative appearances so screen readers skip it. */
  alt?: string;
}

/**
 * Relly the relish-jar mascot, rendered from lightweight SVGs in `public/mascot-svg/`.
 * Decorative by default (`alt=""`, `aria-hidden="true"`).
 */
export function RellyMascot({
  pose,
  size = "md",
  alt = "",
  className = "",
  ...props
}: RellyMascotProps) {
  const px = SIZE_PX[size];
  const decorative = alt === "";

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/mascot-svg/${pose}.svg`}
      alt={alt}
      aria-hidden={decorative ? true : undefined}
      width={px}
      height={px}
      decoding="async"
      draggable={false}
      data-relly-pose={pose}
      className={`inline-block shrink-0 select-none pointer-events-none object-contain ${SIZE_CLASS[size]} ${className}`}
      {...props}
    />
  );
}
