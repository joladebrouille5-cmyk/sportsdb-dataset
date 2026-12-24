import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { create } from "zustand";
import { spring, useReducedMotion } from "../fx/motion";
import { Sheet } from "../ui/components/Sheet";

interface LayersState {
  toast: { id: number; text: string } | null;
  sheet: { title: string; content: ReactNode } | null;
  showToast(text: string): void;
  openSheet(title: string, content: ReactNode): void;
  closeSheet(): void;
}

let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Global layers: short messages and a sheet any screen can open, above every screen. */
export const useLayers = create<LayersState>((set) => ({
  toast: null,
  sheet: null,
  showToast: (text) => {
    clearTimeout(toastTimer);
    const id = ++toastId;
    set({ toast: { id, text } });
    toastTimer = setTimeout(() => set((s) => (s.toast?.id === id ? { toast: null } : s)), 2200);
  },
  openSheet: (title, content) => set({ sheet: { title, content } }),
  closeSheet: () => set({ sheet: null }),
}));

export function Layers() {
  const toast = useLayers((s) => s.toast);
  const sheet = useLayers((s) => s.sheet);
  const closeSheet = useLayers((s) => s.closeSheet);
  const reduce = useReducedMotion();
  return (
    <div className="layers">
      {/* While it closes, the sheet keeps showing the title and content it had. */}
      <Sheet open={sheet !== null} onClose={closeSheet} title={sheet?.title ?? ""}>
        {sheet?.content}
      </Sheet>
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="layers-toast cut"
            role="status"
            initial={{ opacity: 0, y: reduce ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.18 } }}
            transition={reduce ? { duration: 0 } : spring.ui}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
