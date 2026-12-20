"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearGuestSessionAction, joinAsGuestAction, joinGroupViaInviteAction } from "@/app/actions/player-account";
import { formatDupr } from "@/lib/domain/rating-display";
import { saveRecentGroup } from "@/lib/storage/recent-groups";
import { ZapIcon } from "@/components/ui/icons";
import { CustomDropdown } from "@/components/ui/custom-dropdown";

interface AccountSummary {
  id: string;
  username: string;
  name: string;
  initialRating: number;
}

interface GuestSummary {
  id: string;
  name: string;
}

export function JoinGroupClient({
  groupId,
  groupName,
  isPublic,
  activePlayerCount,
  account,
  isOrganizer,
  isAccountMember,
  guestPlayer,
  continueTo = null,
}: {
  groupId: string;
  groupName: string;
  isPublic: boolean;
  activePlayerCount: number;
  account: AccountSummary | null;
  isOrganizer: boolean;
  isAccountMember: boolean;
  guestPlayer: GuestSummary | null;
  /** Where to go after joining, e.g. a shared session link inside this group. */
  continueTo?: string | null;
}) {
  const router = useRouter();
  const destination = continueTo ?? `/g/${groupId}`;
  const joinPath = continueTo ? `/g/${groupId}/join?next=${encodeURIComponent(continueTo)}` : `/g/${groupId}/join`;

  // Account join state
  const [accountJoining, setAccountJoining] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  // Guest join state
  const [guestName, setGuestName] = useState("");
  const [guestSkill, setGuestSkill] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [guestJoining, setGuestJoining] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [switchingGuest, setSwitchingGuest] = useState(false);

  const handleSwitchGuest = async () => {
    setSwitchingGuest(true);
    setGuestError(null);
    const result = await clearGuestSessionAction({ groupId });
    if (result.ok) {
      router.refresh();
      return;
    }
    setGuestError(result.error);
    setSwitchingGuest(false);
  };

  const isAlreadyInGroup = isOrganizer || isAccountMember || Boolean(guestPlayer);

  const handleAccountJoin = async () => {
    setAccountJoining(true);
    setAccountError(null);
    const result = await joinGroupViaInviteAction({ groupId });
    if (result.ok) {
      saveRecentGroup({ id: groupId, name: groupName });
      router.push(destination);
      router.refresh();
      return;
    }
    setAccountError(result.error);
    setAccountJoining(false);
  };

  const handleGuestJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed) {
      setGuestError("Please enter your name.");
      return;
    }
    setGuestJoining(true);
    setGuestError(null);
    const result = await joinAsGuestAction({
      groupId,
      name: trimmed,
      skillLevel: guestSkill,
    });
    if (result.ok) {
      saveRecentGroup({ id: groupId, name: groupName });
      router.push(destination);
      router.refresh();
      return;
    }
    setGuestError(result.error);
    setGuestJoining(false);
  };

  const renderJoinCard = (badge: string, children: React.ReactNode) => (
    <section className="relative w-full max-w-md rounded-3xl border-[3px] border-black bg-surface p-6 sm:p-8 text-center space-y-5">
      <Link
        href="/"
        aria-label="Return home"
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black text-xl font-black hover:bg-warning cursor-pointer"
      >
        ×
      </Link>
      <div className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-accent border-2 border-black">
        {badge}
      </div>
      {children}
    </section>
  );

  // Case 1: Already a member
  if (isAlreadyInGroup) {
    return renderJoinCard(
      isOrganizer ? "Group Organizer" : "Already a Member",
      <>
        <div>
          <h1 className="font-display text-3xl font-black tracking-tight text-black mb-2">
            {groupName}
          </h1>
          <p className="text-sm font-bold text-neutral-700">
            {guestPlayer
              ? `You are joined to this group on this device as guest "${guestPlayer.name}".`
              : account
              ? `You are already a member as @${account.username} (${account.name}).`
              : "You are already a member of this group."}
          </p>
        </div>

        {guestPlayer && guestError && (
          <div role="alert" className="rounded-xl border-2 border-black bg-danger p-2.5 text-xs font-black text-black">
            {guestError}
          </div>
        )}

        <div className="pt-2 space-y-3">
          <Link
            href={destination}
            className="block text-center w-full py-3.5 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-lg font-bold shadow-[4px_4px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]"
          >
            {continueTo ? "Continue →" : "Go to Group Dashboard →"}
          </Link>
          {guestPlayer && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm font-bold">
              <button
                type="button"
                onClick={handleSwitchGuest}
                disabled={switchingGuest}
                data-testid="switch-guest-button"
                className="text-black underline hover:text-neutral-700 disabled:opacity-50 cursor-pointer"
              >
                {switchingGuest ? "Switching…" : "Not you? Switch guest"}
              </button>
              <Link
                href={`/player-login?next=${encodeURIComponent(joinPath)}`}
                className="text-neutral-700 underline hover:text-black"
              >
                Sign in
              </Link>
            </div>
          )}
          <Link
            href="/"
            className="block text-center text-sm font-bold text-neutral-600 underline hover:text-black"
          >
            Back to Home
          </Link>
        </div>
      </>
    );
  }

  // Case 2: Signed in with an account, but not a member yet
  if (account) {
    return renderJoinCard(
      "Group Invitation",
      <>
        <div>
          <h1 className="font-display text-3xl font-black tracking-tight text-black mb-1">
            Join {groupName}
          </h1>
          <p className="text-xs font-bold text-neutral-600">
            {activePlayerCount} active player{activePlayerCount === 1 ? "" : "s"} • {isPublic ? "Public Group" : "Private Group"}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-black bg-neutral-50 p-4 text-left">
          <span className="text-xs font-bold text-neutral-600 block mb-1">
            Signing in as
          </span>
          <div className="font-display text-lg font-black text-black">
            @{account.username}
          </div>
          <div className="text-xs font-bold text-neutral-700">
            {account.name} (Starting Rating: {formatDupr(account.initialRating)})
          </div>
        </div>

        {accountError && (
          <div role="alert" className="rounded-xl border-2 border-black bg-danger p-3 text-sm font-black text-black">
            {accountError}
          </div>
        )}

        <div className="pt-2 space-y-3">
          <button
            type="button"
            onClick={handleAccountJoin}
            disabled={accountJoining}
            className="block text-center w-full py-3.5 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-lg font-bold shadow-[4px_4px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
          >
            {accountJoining ? "Joining Group…" : "Join Group Now"}
          </button>
          <div className="text-xs font-bold text-neutral-600">
            <span>Not you? </span>
            <Link
              href={`/player-login?next=${encodeURIComponent(joinPath)}`}
              className="font-black text-black underline"
            >
              Switch Account
            </Link>
          </div>
        </div>
      </>
    );
  }

  // Case 3: Visitor is NOT signed in on this device
  return renderJoinCard(
    "Group Invitation",
    <>
      <div>
        <h1 className="font-display text-3xl font-black tracking-tight text-black mb-1">
          Join {groupName}
        </h1>
        <p className="text-xs font-bold text-neutral-600">
          {activePlayerCount} player{activePlayerCount === 1 ? "" : "s"} • {isPublic ? "Public Group" : "Private Group"}
        </p>
      </div>

      <p className="text-sm font-bold text-neutral-700">
        You were invited to play with this group! Choose how you would like to join:
      </p>

      {/* Option 1: Guest Join Form */}
      <div className="rounded-2xl border-2 border-black bg-yellow-50 p-4 text-left space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-black flex items-center gap-1.5">
            <ZapIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Quick Guest Join</span>
          </span>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-black text-accent">
            No Password
          </span>
        </div>
        <p className="text-xs font-bold text-neutral-700">
          Play right away on this device without creating an account.
        </p>

        {guestError && (
          <div role="alert" className="rounded-xl border-2 border-black bg-danger p-2.5 text-xs font-black text-black">
            {guestError}
          </div>
        )}

        <form onSubmit={handleGuestJoin} className="space-y-3">
          <div>
            <label htmlFor="guest-join-name" className="block text-xs font-bold text-black mb-1">
              Your Name
            </label>
            <input
              id="guest-join-name"
              type="text"
              required
              maxLength={80}
              placeholder="e.g. Alex"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              aria-describedby="guest-join-name-hint"
              className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            />
            <p id="guest-join-name-hint" className="mt-1.5 text-xs font-bold text-neutral-700">
              Already on the roster? Use the name your organizer added and you&apos;ll take that spot.
            </p>
          </div>

          <div>
            <label htmlFor="guest-join-skill" className="block text-xs font-bold text-black mb-1">
              Skill Level
            </label>
            <CustomDropdown
              id="guest-join-skill"
              ariaLabel="Skill Level"
              value={guestSkill}
              onChange={(val) => setGuestSkill(val as "beginner" | "intermediate" | "advanced")}
              options={[
                { value: "beginner", label: "Beginner (2.000 – 2.999)" },
                { value: "intermediate", label: "Intermediate (3.000 – 3.999)" },
                { value: "advanced", label: "Advanced (4.000+)" },
              ]}
              sizeVariant="sm"
              className="w-full"
              buttonClassName="w-full justify-between"
            />
          </div>

          <button
            type="submit"
            disabled={guestJoining || !guestName.trim()}
            className="w-full py-2.5 px-4 rounded-xl bg-black hover:bg-neutral-900 text-accent text-base font-bold shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
          >
            {guestJoining ? "Joining as Guest…" : "Join as Guest"}
          </button>
        </form>
      </div>

      {/* Divider */}
      <div className="relative flex py-1 items-center">
        <div className="flex-grow border-t-2 border-neutral-200"></div>
        <span className="flex-shrink mx-3 text-xs font-bold text-neutral-600">
          Or with a Player Account
        </span>
        <div className="flex-grow border-t-2 border-neutral-200"></div>
      </div>

      {/* Option 2 & 3: Sign In or Create Account */}
      <div className="space-y-2">
        <Link
          href={`/player-login?next=${encodeURIComponent(joinPath)}`}
          className="block text-center w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-base font-bold shadow-[3px_3px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5"
        >
          Sign In to Existing Account
        </Link>
        <Link
          href={`/player-signup?next=${encodeURIComponent(joinPath)}`}
          className="block text-center w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-50 text-black border-2 border-black text-base font-bold shadow-[3px_3px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5"
        >
          Create New Account
        </Link>
      </div>

      <p className="text-xs font-semibold text-neutral-600">
        Player accounts keep track of ratings, matches, and synergies across all your devices.
      </p>
    </>
  );
}

