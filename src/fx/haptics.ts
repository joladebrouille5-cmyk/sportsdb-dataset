import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { useGame } from "../core/store";

export type Haptic = "selection" | "light" | "medium" | "heavy" | "success" | "warning";

const run: Record<Haptic, () => Promise<void>> = {
  // The plugin's Android "selection" is a soft 100 ms buzz; a 10 ms pulse is the crisp tick a selection wants.
  selection: () => Haptics.vibrate({ duration: 10 }),
  light: () => Haptics.impact({ style: ImpactStyle.Light }),
  medium: () => Haptics.impact({ style: ImpactStyle.Medium }),
  heavy: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  success: () => Haptics.notification({ type: NotificationType.Success }),
  warning: () => Haptics.notification({ type: NotificationType.Warning }),
};

/** Vibrates on the phone; nothing on the web, when vibrations are off in the settings, or without a vibrator. */
export function haptic(h: Haptic): void {
  if (!Capacitor.isNativePlatform() || !useGame.getState().save.settings.haptics) return;
  try {
    void run[h]().catch(() => {});
  } catch {
    // No vibrator, or the plugin is missing: a gesture without a vibration is still a gesture.
  }
}
