"use server";

import { getNeonAuth } from "@/lib/auth/neon-server";

export async function checkNeonServerSessionAction() {
  // The test page is development-only (#220); so is the action behind it.
  if (process.env.NODE_ENV === "production") return { ok: false, error: "Not available." };
  try {
    const session = await getNeonAuth().getSession();
    return { ok: true, session: session?.data || null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
