/**
 * Whether the phone is used with a screen reader. The web never says it; a press made by TalkBack or VoiceOver tells
 * itself, since no finger is behind it: no pressure, no size, no kind of pointer.
 */
let assisted = false;

type Press = Pick<MouseEvent, "detail" | "isTrusted"> & Partial<Pick<PointerEvent, "pointerType" | "width" | "height" | "pressure">>;

/** A press that comes from a screen reader, not from a finger, a mouse or a key. */
export function fromReader({ detail, isTrusted, pointerType, width, height, pressure }: Press): boolean {
  if (!isTrusted) return false;
  // A key presses with no pointer at all; a reader gives one, with nothing in it.
  if (pointerType === undefined || pointerType === "") return detail > 0;
  return pointerType === "touch" && (width ?? 1) <= 1 && (height ?? 1) <= 1 && !pressure && detail === 0;
}

if (typeof document !== "undefined") {
  const listen = (e: Event) => {
    if (fromReader(e as PointerEvent)) assisted = true;
  };
  document.addEventListener("click", listen, { capture: true, passive: true });
}

export const usesReader = (): boolean => assisted;

/** How long a voice takes to read texts one after the other, in milliseconds: some fifteen signs a second. */
export const readingTime = (...texts: string[]): number => 1_500 + texts.join(". ").length * 68;
