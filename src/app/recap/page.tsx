import Link from "next/link";
import { notFound } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { RecapBook } from "@/components/recap/recap-book";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { loadRecapChemistryPartner } from "@/lib/recap/recap-data";

export const dynamic = "force-dynamic";

export default async function RecapPage() {
  // Pre-launch: anyone outside the preview allowlist, signed in or not, gets a 404.
  const accountId = await getActivePlayerAccountId();
  if (!accountId) notFound();
  const repository = getActionRepository();
  const account = await repository.getPlayerAccount(accountId);
  if (!account || !canViewRecap(account.username)) notFound();

  const chemistryPartner = await loadRecapChemistryPartner(repository, accountId);

  return (
    <main className="min-h-screen overflow-x-hidden p-4 pb-24 sm:p-6">
      <div className="mx-auto max-w-sm">
        <Link href="/players" className="text-sm font-bold text-black underline underline-offset-4">
          Back to profile
        </Link>
      </div>
      <div className="mt-6">
        <RecapBook year={RECAP_YEAR} playerName={account.name} chemistryPartner={chemistryPartner} />
      </div>
    </main>
  );
}
