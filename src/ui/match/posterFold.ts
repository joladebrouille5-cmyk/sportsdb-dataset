import gsap from "gsap";

/** How the two clubs hold the whole screen, in shares of its width and height. */
export interface Spread {
  /** Where the edge of the home slab starts at the top, how far it leans back at the foot, and the slice it leaves. */
  top: number;
  lean: number;
  gap: number;
  /** The middle of each club, and how large it is shown. */
  clubs: [[x: number, y: number], [x: number, y: number]];
  scale: number;
  /** The height of the plate's middle, and how large it is shown. */
  plate: [y: number, scale: number];
}

const FOLD_S = 0.62;

/** Two clubs over the whole screen, then the head of the screen (Poster.tsx): `spread` first, `fold` later in `tl`. */
export function posterFold(el: HTMLElement, s: Spread) {
  const all = gsap.utils.selector(el);
  const q = (selector: string) => all<HTMLElement>(selector);
  const [w, h] = [el.clientWidth, el.clientHeight];
  const box = el.getBoundingClientRect();
  const [ground, plate, header] = [q(".poster-ground")[0]!, q(".poster-plate")[0]!, q(".poster-head")[0]!];
  const photo = ground.querySelector("img")!;
  const head = header.offsetHeight;
  // Seen in the head, the edges are those of the stylesheet: from 40 to 32 hundredths, a slice of 28.
  const slab = (i: number, tall: number, top: number, lean: number, gap: number) => {
    const [at, foot] = [w * top, w * (top - lean)];
    return i === 0
      ? `polygon(0px 0px, ${at}px 0px, ${foot}px ${tall}px, 0px ${tall}px)`
      : `polygon(${at + w * gap}px 0px, ${w}px 0px, ${w}px ${tall}px, ${foot + w * gap}px ${tall}px)`;
  };
  const middles = q(".poster-club").map((c) => {
    const r = c.getBoundingClientRect();
    return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2] as const;
  });
  const rise = photo.offsetTop;

  return {
    spread() {
      q(".poster-club").forEach((c, i) => {
        const [x, y] = s.clubs[i]!;
        gsap.set(c, { x: w * x - middles[i]![0], y: h * y - middles[i]![1], scale: s.scale });
      });
      gsap.set(plate, { y: h * s.plate[0] - plate.offsetTop - plate.offsetHeight / 2, scale: s.plate[1] });
    },
    /** Ends FOLD_S later, back in the hands of the stylesheet, which holds the same places at any size. */
    fold(tl: gsap.core.Timeline, at: number) {
      const go = { duration: FOLD_S, ease: "expo.inOut" };
      q(".poster-slab").forEach((e, i) => {
        tl.fromTo(e, { clipPath: slab(i, h, s.top, s.lean, s.gap) }, { clipPath: slab(i, head, 0.4, 0.08, 0.28), ...go }, at);
      });
      tl.fromTo(ground, { clipPath: "inset(0px 0px 0px 0px)" }, { clipPath: `inset(0px 0px ${ground.offsetHeight - head}px 0px)`, ...go }, at)
        .fromTo(photo, { top: 0 }, { top: rise, ...go }, at)
        .to(q(".poster-club"), { x: 0, y: 0, scale: 1, ...go }, at)
        .to(plate, { y: 0, scale: 1, ...go }, at)
        // Of the photo and its box, only what the fold wrote: the box carries the photo's limit in its style (Poster.tsx).
        .set(ground, { clearProps: "clipPath" }, at + FOLD_S + 0.01)
        .set(photo, { clearProps: "top" }, at + FOLD_S + 0.01)
        .set(q(".poster-slab, .poster-club, .poster-plate"), { clearProps: "all" }, at + FOLD_S + 0.01);
    },
  };
}
