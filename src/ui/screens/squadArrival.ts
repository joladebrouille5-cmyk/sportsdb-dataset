import { create } from "zustand";
import type { SlotRef } from "../../club/squad";

/** A place another screen asks the team screen to open on, once. */
export const useArrival = create<{ slot: SlotRef | null }>(() => ({ slot: null }));
