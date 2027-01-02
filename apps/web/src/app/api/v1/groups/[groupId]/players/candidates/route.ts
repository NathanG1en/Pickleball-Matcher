import { getRosterService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { formatDupr } from "@/lib/domain/rating-display";

/**
 * Who an organizer can add to the group: accounts matching `q` (or suggestions without it), and
 * guests from the organizer's other groups. Private ratings are already removed by the service.
 */
export async function GET(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "organize");
    const query = (new URL(request.url).searchParams.get("q") ?? "").trim().replace(/^@/, "").slice(0, 24);
    const service = getRosterService();
    const [accounts, guests] = await Promise.all([
      query.length >= 2 ? service.searchAccounts(access, query) : service.suggestAccounts(access),
      service.sharedGroupGuests(groupId, accountId),
    ]);
    return apiOk({
      accounts: accounts.map((account) => ({
        accountId: account.accountId,
        username: account.username,
        name: account.name,
        rating: account.rating ?? null,
        dupr: !account.isRestricted && account.rating !== undefined ? formatDupr(account.rating) : null,
        isRestricted: account.isRestricted ?? false,
        alreadyInGroup: account.alreadyInGroup ?? false,
      })),
      guests: guests.map((guest) => ({
        guestAccountId: guest.guestAccountId,
        name: guest.name,
        rating: guest.rating,
        dupr: formatDupr(guest.rating),
        sourceGroupName: guest.sourceGroupName,
      })),
    });
  });
}
