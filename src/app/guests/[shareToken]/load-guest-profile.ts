import { notFound } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export async function loadGuestProfileData(shareToken: string) {
  const repository = getActionRepository();
  const guest = await repository.getGuestAccountByShareToken(shareToken);

  if (!guest) {
    notFound();
  }

  const [guestGroups, stats, viewerAccountId] = await Promise.all([
    repository.listGuestAccountGroups(guest.id),
    repository.getGuestAccountStats(guest.id),
    getActivePlayerAccountId(),
  ]);

  return {
    repository,
    guest,
    activeGuestGroups: guestGroups.filter((g) => g.active),
    stats,
    viewerAccountId,
  };
}
