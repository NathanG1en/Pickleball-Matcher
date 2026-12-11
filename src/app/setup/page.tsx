import Link from "next/link";
import { redirect } from "next/navigation";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { CreateGroupForm } from "@/components/groups/create-group-form";
import { XIcon } from "@/components/ui/icons";

export default async function SetupGroupPage() {
  if (!(await getActivePlayerAccountId())) redirect("/player-login?next=%2Fsetup");
  return (
    <main data-fill-screen className="flex flex-1 items-center justify-center p-4 sm:p-6">
      <section className="relative w-full max-w-md rounded-3xl border-[3px] border-black bg-[#FFFDF7] p-6 text-black shadow-[8px_8px_0px_0px_#000] sm:p-8">
        <Link
          href="/players"
          aria-label="Return to profile"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-[#FFFDF7] hover:bg-[#fde047]"
        >
          <XIcon className="h-4 w-4 stroke-[2.5]" />
        </Link>
        <header className="mb-6 space-y-2 text-center">
          <h1 className="font-display text-4xl font-black uppercase tracking-tight">Create Group</h1>
          <p className="text-sm font-bold text-neutral-700">You&apos;ll be the host. You can invite other player accounts to organize with you.</p>
        </header>
        <CreateGroupForm />
      </section>
    </main>
  );
}
