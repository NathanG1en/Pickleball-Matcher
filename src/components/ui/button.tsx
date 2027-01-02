import React from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "dark"
  | "danger"
  | "outline"
  | "ghost"
  | "icon";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const baseClasses =
  "inline-flex items-center justify-center text-center leading-tight font-black rounded-xl border-2 border-black transition-[transform,background-color,box-shadow,border-color,color] select-none cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-black hover:bg-accent-hover focus-visible:ring-black active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
  secondary:
    "bg-white text-black hover:bg-neutral-100 focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
  dark:
    "bg-black text-white hover:bg-neutral-800 focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
  danger:
    "bg-danger text-black hover:bg-danger-hover focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
  outline:
    "bg-transparent text-black hover:bg-neutral-100 focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
  ghost:
    "bg-transparent text-black border-transparent shadow-none hover:bg-black/5 hover:border-black hover:shadow-[2px_2px_0px_0px_#000] focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5",
  icon:
    "bg-white text-black hover:bg-neutral-100 focus-visible:ring-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-sm min-h-[36px]",
  md: "px-4 py-2.5 text-base min-h-[44px]",
  lg: "px-6 py-3.5 text-lg min-h-[52px]",
  icon: "w-11 h-11 p-0",
};

function getShadowClass(variant: ButtonVariant, size: ButtonSize): string {
  if (variant === "ghost") return "";
  if (variant === "icon" || size === "sm" || size === "icon") {
    return "shadow-[2px_2px_0px_0px_#000]";
  }
  return "shadow-[4px_4px_0px_0px_#000]";
}

export function buttonVariants({
  variant = "primary",
  size = "md",
  className = "",
}: ButtonStyleOptions = {}): string {
  const shadow = getShadowClass(variant, size);
  return `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]}${shadow ? ` ${shadow}` : ""}${className ? ` ${className}` : ""}`;
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={buttonVariants({ variant, size, className })}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
