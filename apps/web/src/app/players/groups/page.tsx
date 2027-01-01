import Link from "next/link";
import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { PublicGroupList } from "@/components/players/public-group-list";
import { buttonVariants } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";
import {
  MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS,
  MobileScrollHeader,
} from "@/components/ui/mobile-scroll-header";

export default async function PublicGroupsPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect("/player-login?next=%2Fplayers%2Fgroups");
  }
  const { q = "", filter } = await searchParams;
  const groups = await getActionRepository().listPublicGroups("", accountId);
  return (
    <main className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 lg:p-8">
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-3.5 sm:space-y-4">
        {/* Unboxed Header */}
        <MobileScrollHeader
          align="left"
          title="Find a group"
          focusTargetId="group-search"
          focusButtonLabel="Jump to group search"
          rightSlot={
            <Link
              href="/setup"
              aria-label="Create group"
              title="Create group"
              data-testid="header-create-group-button"
              className={MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS}
            >
              <PlusIcon className="h-4 w-4 stroke-[2.75]" />
            </Link>
          }
        >
          <header className="flex items-center justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-4xl sm:text-5xl font-black uppercase tracking-tight leading-none text-black">
                Find a group
              </h1>
            </div>
            <Link
              href="/setup"
              data-tour="create-group-btn"
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "shrink-0 whitespace-nowrap font-bold sm:px-4 sm:py-2.5",
              })}
            >
              + Create Group
            </Link>
          </header>
        </MobileScrollHeader>

        <PublicGroupList
          groups={groups}
          isSignedIn={true}
          initialQuery={q}
          initialFilter={filter === "my-groups" ? "my-groups" : "all"}
        />
      </section>
    </main>
  );
}
