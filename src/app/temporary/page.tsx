import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { TemporaryGroupClient } from "@/components/temporary/temporary-group-client";

export default async function TemporaryGroupPage() {
  const accountId = await getActivePlayerAccountId();
  let userGroups: { id: string; name: string; players: { id: string; name: string }[] }[] = [];

  if (accountId) {
    try {
      const repository = getActionRepository();
      const groups = await repository.listAccountGroups(accountId);
      const organized = await Promise.all(
        groups.map(async (g) => {
          const access = await getGroupAccess(g.id, { accountId });
          if (!(await can(access, "organize")).allowed) return null;
          const players = await repository.listPlayers(g.id);
          return {
            id: g.id,
            name: g.name,
            players: players.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name })),
          };
        }),
      );
      userGroups = organized.filter((g): g is NonNullable<typeof g> => g !== null);
    } catch {
      // Fallback in test/in-memory environments without db
    }
  }

  return <TemporaryGroupClient accountId={accountId} userGroups={userGroups} />;
}
