"use client";

import { XIcon } from "@/components/ui/icons";
import type { LineupInteraction } from "./use-lineup-interaction";

/** A player in the proposed lineup: on a team, or in the sitting pool. Draggable while unlocked. */
export function LineupPlayerChip({
  playerId,
  name,
  variant,
  interaction,
}: {
  playerId: string;
  name: string;
  variant: "team" | "sitting";
  interaction: LineupInteraction;
}) {
  const { isUnlocked } = interaction;
  const isSelected = interaction.selectedPlayerId === playerId;
  const isTeam = variant === "team";
  const chipClass = isTeam
    ? `flex min-h-11 max-w-full items-center justify-center gap-0.5 rounded-lg leading-tight transition-[transform,background-color,color] @xl:gap-1.5 @xl:text-lg ${
        isUnlocked
          ? `border-[1.5px] border-black px-1 py-1 text-xs font-bold text-black @sm:text-sm @xl:px-3 cursor-grab active:cursor-grabbing ${
              isSelected ? "bg-accent ring-2 ring-black" : "bg-white hover:bg-neutral-50"
            }`
          : "text-sm font-extrabold text-white"
      }`
    : `inline-flex min-h-10 sm:min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-black text-black text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        isSelected
          ? "bg-accent ring-2 ring-black scale-105"
          : isUnlocked
          ? "bg-team-2 hover:bg-yellow-200 cursor-grab active:cursor-grabbing hover:scale-[1.02]"
          : "bg-team-2"
      }`;
  const Tag = isTeam ? "div" : "span";
  return (
    <Tag {...interaction.chipHandlers(playerId)} className={chipClass}>
      {isUnlocked && <span className={`text-neutral-600 select-none text-xs ${isTeam ? "hidden @xl:inline" : ""}`}>⋮⋮</span>}
      {isTeam ? <span className="min-w-0 break-words">{name}</span> : name}
      {isTeam && isUnlocked && (
        <button
          type="button"
          title="Bench to sitting pool"
          aria-label="Bench to sitting pool"
          onClick={(e) => {
            e.stopPropagation();
            interaction.benchPlayer(playerId);
          }}
          className="relative -mr-0.5 flex h-7 w-5 shrink-0 items-center justify-center text-neutral-600 hover:text-black rounded hover:bg-neutral-200 before:absolute before:-inset-y-2 before:-inset-x-1 before:content-['']"
        >
          <XIcon className="h-3 w-3" />
        </button>
      )}
    </Tag>
  );
}

/** An open slot on a team with one player; tapping it moves the selected player in. */
export function AddPartnerSlot({
  courtNumber,
  team,
  interaction,
}: {
  courtNumber: number;
  team: 1 | 2;
  interaction: LineupInteraction;
}) {
  return (
    <button
      type="button"
      onClick={() => interaction.placeSelectedOnTeam(courtNumber, team)}
      className={`min-h-11 max-w-full px-2 py-1 rounded-lg border-2 border-dashed border-black text-sm font-bold leading-tight transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        interaction.selectedPlayerId
          ? "bg-accent hover:bg-accent-hover text-black motion-safe:animate-pulse cursor-pointer"
          : "bg-white/80 text-neutral-700 hover:bg-white hover:text-black"
      }`}
    >
      Add Partner
    </button>
  );
}
