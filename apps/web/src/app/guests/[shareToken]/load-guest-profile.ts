import { notFound } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { loadGuestProfileView } from "@/lib/guests/guest-profile-view";

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export async function loadGuestProfileData(shareToken: string) {
  const viewerAccountId = await getActivePlayerAccountId();
  const view = await loadGuestProfileView(getActionRepository(), shareToken, viewerAccountId);
  if (!view) {
    notFound();
  }
  return { ...view, viewerAccountId };
}
