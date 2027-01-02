import { getRosterService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { formatDupr } from "@/lib/domain/rating-display";

/**
 * Who an organizer can add to the group: accounts matching `q` (or suggestions without it), and
 * guests from the organizer's other groups. Private ratings are left out.
 */
export async function GET(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "organize");
    const query = (new URL(request.url).searchParams.get("q") ?? "").trim().replace(/^@/, "").slice(0, 24);
    const roster = getRosterService();
    const [accounts, guests] = await Promise.all([
      query.length >= 2 ? roster.searchAccounts(access, query) : roster.suggestAccounts(access),
      roster.sharedGroupGuests(groupId, accountId),
    ]);
    return apiOk({
      accounts: accounts.map((account) => ({
        accountId: account.accountId,
        username: account.username,
        name: account.name,
        isRestricted: account.isRestricted ?? false,
        alreadyInGroup: account.alreadyInGroup ?? false,
        dupr: !account.isRestricted && account.rating !== undefined ? formatDupr(account.rating) : null,
      })),
      guests: guests.map((guest) => ({
        guestAccountId: guest.guestAccountId,
        name: guest.name,
        sourceGroupName: guest.sourceGroupName,
        dupr: formatDupr(guest.rating),
      })),
    });
  });
}
