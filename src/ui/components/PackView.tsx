import { forwardRef, useRef } from "react";
import type { PackId } from "../../economy/packs";
import { useTilt } from "../../fx/tilt";
import "./pack.css";

/** The pictures of the packs and of their stage, rendered by scripts/packs/build.py. */
export const packArt = (name: string): string => `img/packs/${name}.webp`;

export interface PackViewProps {
  pack: PackId;
  /** Leans with the phone or the pointer, and turns slowly by itself: for the one pack in the light. */
  live?: boolean;
}

/**
 * A pack: a pouch of printed foil, the same object on the shelf of the store and in its opening. It takes the width of
 * the box that holds it. Its folds are drawn in three pictures: the pack facing the light, and the glints they throw
 * when it leans to one side or the other (pack.css).
 */
export const PackView = forwardRef<HTMLDivElement, PackViewProps>(function PackView({ pack, live = false }, ref) {
  const lean = useRef<HTMLDivElement>(null);
  useTilt(lean, { max: 13, enabled: live });
  return (
    <div ref={ref} className="pack" data-pack={pack} data-live={live || undefined}>
      <div ref={lean} className="pack-lean">
        <div className="pack-turn">
          <img className="pack-foil" src={packArt(pack)} alt="" decoding="sync" draggable={false} />
          <img className="pack-glint pack-glint--left" src={packArt(`${pack}-g`)} alt="" decoding="sync" draggable={false} />
          <img className="pack-glint pack-glint--right" src={packArt(`${pack}-d`)} alt="" decoding="sync" draggable={false} />
        </div>
      </div>
    </div>
  );
});
