"use client";

import React, { useState } from "react";
import type { StayTogetherPair } from "@/lib/matchmaking/types";
import { CustomDropdown } from "@/components/ui/custom-dropdown";

export function StayTogetherEditor({ players, pairs, onChange, disabled = false, eligibleIds, pending = false, flat = false }: {
  players: readonly { id: string; name: string }[];
  pairs: readonly StayTogetherPair[];
  onChange?: (pairs: readonly StayTogetherPair[]) => void;
  disabled?: boolean;
  eligibleIds?: readonly string[];
  pending?: boolean;
  flat?: boolean;
}) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const used = new Set(pairs.flat());
  const names = new Map(players.map(p => [p.id, p.name]));
  const available = players.filter(p => !used.has(p.id) && (!eligibleIds || eligibleIds.includes(p.id)));
  const options = available.slice().sort((a, b) => a.name.localeCompare(b.name));
  return <section
    className={
      flat
        ? "space-y-3"
        : "rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-5 space-y-3 shadow-[4px_4px_0px_0px_#000]"
    }
    data-testid="stay-together-settings"
  >
    <h2 className={flat ? "font-display text-base sm:text-lg font-black uppercase tracking-wider text-black" : "font-display text-xl sm:text-2xl font-black text-black"}>
      Stay Together <span className="text-xs font-sans font-semibold normal-case text-neutral-500">(optional)</span>
    </h2>
    <p className="text-xs sm:text-sm text-neutral-600">Friends play and sit together. With one bench spot, everyone takes turns sitting and the other friend gets a temporary teammate.</p>
    {onChange && <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="min-w-0">
          <span className="block text-xs font-black uppercase tracking-wider text-neutral-600 mb-1">
            First Friend
          </span>
          <CustomDropdown
            ariaLabel="First friend"
            className="w-full min-w-0"
            buttonClassName="w-full justify-between px-2.5 py-2 rounded-xl text-xs sm:text-sm"
            disabled={disabled}
            value={first}
            onChange={(val) => { setFirst(val); setSecond(""); }}
            options={[{ value: "", label: "Select player..." }, ...options.map(p => ({ value: p.id, label: p.name }))]}
            sizeVariant="sm"
          />
        </div>
        <div className="min-w-0">
          <span className="block text-xs font-black uppercase tracking-wider text-neutral-600 mb-1">
            Second Friend
          </span>
          <CustomDropdown
            ariaLabel="Second friend"
            className="w-full min-w-0"
            buttonClassName="w-full justify-between px-2.5 py-2 rounded-xl text-xs sm:text-sm"
            disabled={disabled || !first}
            value={second}
            onChange={(val) => setSecond(val)}
            options={[{ value: "", label: "Select player..." }, ...options.filter(p => p.id !== first).map(p => ({ value: p.id, label: p.name }))]}
            sizeVariant="sm"
          />
        </div>
      </div>
      <button type="button" disabled={disabled || !available.some(p => p.id === first) || !available.some(p => p.id === second) || first === second} className="w-full rounded-xl border-2 border-[#111111] bg-[#C8F82B] hover:bg-[#b9ea1e] text-[#111111] px-4 py-2.5 text-sm font-black shadow-[2px_2px_0px_0px_#111111] disabled:opacity-50 disabled:shadow-none cursor-pointer transition-all" onClick={() => { onChange([...pairs, [first, second]]); setFirst(""); setSecond(""); }}>+ Add Pair</button>
    </div>}
    {pairs.length ? <ul className="space-y-2">{pairs.map(([a, b]) => <li key={JSON.stringify([a, b])} className="flex items-center justify-between gap-3 rounded-xl border border-[#111111]/20 bg-[#C8F82B]/20 px-3 py-2">
      <span className="font-bold text-sm">{names.get(a) ?? "Unavailable player"} &amp; {names.get(b) ?? "Unavailable player"}</span>
      {onChange && <button type="button" disabled={disabled} aria-label={`Remove pairing ${names.get(a) ?? a} and ${names.get(b) ?? b}`} onClick={() => onChange(pairs.filter(([first, second]) => first !== a || second !== b))} className="rounded-lg border-[1.5px] border-[#111111] bg-white px-2.5 py-1 text-xs font-bold disabled:opacity-50 cursor-pointer">Remove</button>}
    </li>)}</ul> : <p className="text-xs italic font-medium text-neutral-500">No pairs selected. Players rotate normally.</p>}
    {pending && <p role="status" className="text-sm font-bold">Saving pairs…</p>}
  </section>;
}
