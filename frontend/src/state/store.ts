import { create } from "zustand";
import type { BootPayload, ZoneStateOut } from "../api/types";

export type Screen = "title" | "avatar" | "game" | "collection" | "quests" | "menu" | "victory";

/**
 * Determines the active zone from an array of zone states.
 * Returns the highest-numbered zone with status "active",
 * or the highest "complete" zone if none are active.
 * Falls back to zone 1 if the array is empty or has no valid zones.
 */
export function determineActiveZone(zones: ZoneStateOut[]): number {
  const active = zones.filter(z => z.status === "active");
  if (active.length > 0) return Math.max(...active.map(z => z.zone));
  const complete = zones.filter(z => z.status === "complete");
  if (complete.length > 0) return Math.max(...complete.map(z => z.zone));
  return 1;
}

interface GameStore {
  screen: Screen;
  boot: BootPayload | null;
  // When set, a React challenge overlay is shown over the Phaser overworld.
  challengeQuestId: string | null;
  // Zone progression state
  activeZone: number;
  zoneStates: ZoneStateOut[];
  // Dialogue overlay state
  dialogueOpen: { npcName: string; text: string } | null;
  // Sparkles collected by exploring the overworld (cosmetic, session-local).
  sparkles: number;
  // Read-aloud (TTS) muted? Persisted in localStorage.
  muted: boolean;

  setScreen: (s: Screen) => void;
  setBoot: (b: BootPayload) => void;
  openChallenge: (questId: string) => void;
  closeChallenge: () => void;
  crystals: () => number;
  // Zone setters
  setActiveZone: (zone: number) => void;
  setZoneStates: (states: ZoneStateOut[]) => void;
  // Dialogue setters
  openDialogue: (npcName: string, text: string) => void;
  closeDialogue: () => void;
  addSparkle: () => void;
  setMuted: (m: boolean) => void;
}

function initialMuted(): boolean {
  try { return localStorage.getItem("cv_muted") === "1"; } catch { return false; }
}

export const useGame = create<GameStore>((set, get) => ({
  screen: "title",
  boot: null,
  challengeQuestId: null,
  activeZone: 1,
  zoneStates: [],
  dialogueOpen: null,
  sparkles: 0,
  muted: initialMuted(),

  setScreen: (screen) => set({ screen }),
  setBoot: (boot) => {
    const zoneStates = boot.zones ?? [];
    const activeZone = determineActiveZone(zoneStates);
    set({ boot, zoneStates, activeZone });
  },
  openChallenge: (challengeQuestId) => set({ challengeQuestId }),
  closeChallenge: () => set({ challengeQuestId: null }),
  crystals: () => get().boot?.profile.crystals ?? 0,
  setActiveZone: (activeZone) => set({ activeZone }),
  setZoneStates: (zoneStates) => set({ zoneStates }),
  openDialogue: (npcName, text) => set({ dialogueOpen: { npcName, text } }),
  closeDialogue: () => set({ dialogueOpen: null }),
  addSparkle: () => set((s) => ({ sparkles: s.sparkles + 1 })),
  setMuted: (muted) => { try { localStorage.setItem("cv_muted", muted ? "1" : "0"); } catch { /* ignore */ } set({ muted }); },
}));
