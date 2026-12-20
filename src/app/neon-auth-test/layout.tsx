import type { ReactNode } from "react";
import { notFound } from "next/navigation";

/** A developer tool for trying Neon Auth flows: never served in production (#220). */
export default function NeonAuthTestLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
