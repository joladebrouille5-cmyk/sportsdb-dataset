import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { create } from "zustand";

interface LayersState {
  toast: { id: number; text: string } | null;
  sheet: ReactNode | null;
  showToast(text: string): void;
  openSheet(content: ReactNode): void;
  closeSheet(): void;
}

let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Global layers: short messages and sheets, above every screen. */
export const useLayers = create<LayersState>((set) => ({
  toast: null,
  sheet: null,
  showToast: (text) => {
    clearTimeout(toastTimer);
    const id = ++toastId;
    set({ toast: { id, text } });
    toastTimer = setTimeout(() => set((s) => (s.toast?.id === id ? { toast: null } : s)), 2200);
  },
  openSheet: (content) => set({ sheet: content }),
  closeSheet: () => set({ sheet: null }),
}));

export function Layers() {
  const { toast, sheet, closeSheet } = useLayers();
  const reduce = useReducedMotion();
  const t = reduce ? 0 : 0.2;
  return (
    <div className="layers">
      <AnimatePresence>
        {sheet && (
          <motion.div
            key="sheet"
            className="layers-sheet"
            initial={{ opacity: 0, y: reduce ? 0 : 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : 40 }}
            transition={{ duration: t }}
            onClick={closeSheet}
          >
            <div onClick={(e) => e.stopPropagation()}>{sheet}</div>
          </motion.div>
        )}
        {toast && (
          <motion.div
            key={toast.id}
            className="layers-toast"
            role="status"
            initial={{ opacity: 0, y: reduce ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: t }}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
