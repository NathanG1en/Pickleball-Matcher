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
    ? `flex min-h-10 sm:min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-black font-bold text-sm text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        isSelected
          ? "bg-accent ring-2 ring-black scale-105"
          : isUnlocked
          ? "bg-white hover:bg-neutral-50 cursor-grab active:cursor-grabbing hover:scale-[1.02]"
          : "bg-white"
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
    <Tag {...interaction.chipHandlers(playerId)} data-deal-chip className={chipClass}>
      {isUnlocked && <span className="text-neutral-600 select-none text-xs">⋮⋮</span>}
      {isTeam ? <span>{name}</span> : name}
      {isTeam && isUnlocked && (
        <button
          type="button"
          title="Bench to sitting pool"
          aria-label="Bench to sitting pool"
          onClick={(e) => {
            e.stopPropagation();
            interaction.benchPlayer(playerId);
          }}
          className="ml-1 p-0.5 text-neutral-600 hover:text-black rounded hover:bg-neutral-200"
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
      className={`min-h-11 px-3 py-1.5 rounded-lg border-2 border-dashed border-black/60 text-sm font-bold text-neutral-700 transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        interaction.selectedPlayerId
          ? "bg-accent/60 hover:bg-accent border-black text-black motion-safe:animate-pulse cursor-pointer"
          : "hover:border-black hover:text-black"
      }`}
    >
      Add Partner
    </button>
  );
}
