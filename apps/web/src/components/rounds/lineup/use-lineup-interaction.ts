"use client";

import { useState, type DragEvent } from "react";
import type { LineupEditor } from "./use-lineup-editor";

export interface LineupDropZoneHandlers {
  readonly onDragOver: (e: DragEvent<HTMLElement>) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (e: DragEvent<HTMLElement>) => void;
}

export interface LineupChipHandlers {
  readonly draggable: boolean;
  readonly onDragStart: (e: DragEvent<HTMLElement>) => void;
  readonly onDragEnd: () => void;
  readonly onDragOver: (e: DragEvent<HTMLElement>) => void;
  readonly onDrop: (e: DragEvent<HTMLElement>) => void;
  readonly onClick: () => void;
}

export interface LineupInteraction {
  readonly isUnlocked: boolean;
  readonly lock: () => void;
  readonly unlock: () => void;
  readonly selectedPlayerId: string | null;
  readonly clearSelection: () => void;
  readonly activeDropZone: string | null;
  /** Benches a player, dropping the selection if it was them. */
  readonly benchPlayer: (playerId: string) => void;
  /** Moves the selected player into an open slot on a team. */
  readonly placeSelectedOnTeam: (courtNumber: number, team: 1 | 2) => void;
  /** Benches the selected player. */
  readonly benchSelected: () => void;
  readonly chipHandlers: (playerId: string) => LineupChipHandlers;
  readonly dropZoneHandlers: (zoneId: string, onDropPlayer: (playerId: string) => void) => LineupDropZoneHandlers;
}

/**
 * Manual edit mode for the proposed lineup (#291): whether it is unlocked, the player picked for
 * tap-to-swap, and drag and drop between player chips, team slots and the sitting pool.
 */
export function useLineupInteraction(editor: LineupEditor): LineupInteraction {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  const draggedFrom = (e: DragEvent<HTMLElement>) => e.dataTransfer.getData("text/plain") || draggedPlayerId;

  const handlePlayerClick = (playerId: string) => {
    if (!isUnlocked) return;
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
    } else if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
    } else {
      editor.swap(selectedPlayerId, playerId);
      setSelectedPlayerId(null);
    }
  };

  return {
    isUnlocked,
    lock: () => setIsUnlocked(false),
    unlock: () => setIsUnlocked(true),
    selectedPlayerId,
    clearSelection: () => setSelectedPlayerId(null),
    activeDropZone,
    benchPlayer: (playerId) => {
      editor.bench(playerId);
      if (selectedPlayerId === playerId) setSelectedPlayerId(null);
    },
    placeSelectedOnTeam: (courtNumber, team) => {
      if (selectedPlayerId) {
        editor.moveToTeam(selectedPlayerId, courtNumber, team);
        setSelectedPlayerId(null);
      }
    },
    benchSelected: () => {
      if (!selectedPlayerId) return;
      editor.bench(selectedPlayerId);
      setSelectedPlayerId(null);
    },
    chipHandlers: (playerId) => ({
      draggable: isUnlocked,
      onDragStart: (e) => {
        if (!isUnlocked) return;
        e.dataTransfer.setData("text/plain", playerId);
        setDraggedPlayerId(playerId);
      },
      onDragEnd: () => setDraggedPlayerId(null),
      onDragOver: (e) => {
        if (!isUnlocked) return;
        e.preventDefault();
      },
      onDrop: (e) => {
        if (!isUnlocked) return;
        e.preventDefault();
        e.stopPropagation();
        const draggedId = draggedFrom(e);
        if (draggedId) editor.swap(draggedId, playerId);
        setDraggedPlayerId(null);
      },
      onClick: () => handlePlayerClick(playerId),
    }),
    dropZoneHandlers: (zoneId, onDropPlayer) => ({
      onDragOver: (e) => {
        if (!isUnlocked) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setActiveDropZone(zoneId);
      },
      onDragLeave: () => setActiveDropZone(null),
      onDrop: (e) => {
        if (!isUnlocked) return;
        e.preventDefault();
        setActiveDropZone(null);
        const draggedId = draggedFrom(e);
        if (draggedId) onDropPlayer(draggedId);
        setDraggedPlayerId(null);
      },
    }),
  };
}
