import type { ReactNode } from "react";
import credits from "../../../public/audio/credits.json";
import { useNav } from "../../app/nav";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { usePressed } from "../components/Button";
import { TopBar } from "../components/TopBar";
import { FONTS, LIBRARIES, type Work } from "./creditsData";
import "./credits.css";

/** The stadium behind the credits. */
const BACKDROP = 2;

interface Line {
  title: string;
  by: string;
  link?: string | null;
}

/** Whose work the game is made of. */
export function Credits() {
  const go = useNav((s) => s.go);
  const catalog = useGame((s) => s.catalog);
  const photo = catalog?.backdrops[BACKDROP % catalog.backdrops.length];
  const works = (list: Work[]): Line[] => list.map((w) => ({ title: w.name, by: `${w.by} · ${w.licence}` }));
  const page = (
    <div className="cred">
      <TopBar title="Crédits" onBack={() => go({ t: "pop" })} />
      <div className="cred-scroll" data-credits-ready="">
        <Part
          title="Données et images"
          lines={[{ title: "TheSportsDB", by: "Joueurs, photos, blasons, championnats et stades", link: "https://www.thesportsdb.com" }]}
        />
        <Part title="Sons" lines={credits.map((c) => ({ title: c.title, by: `${c.author} · ${c.licence}`, link: c.link }))} />
        <Part title="Polices" lines={works(FONTS)} />
        <Part title="Bibliothèques" lines={works(LIBRARIES)} />
        <p className="cred-owners">
          Les noms, les photos et les blasons appartiennent à leurs propriétaires. FC Omnisport n’est affilié à aucun
          d’eux.
        </p>
      </div>
    </div>
  );
  return photo ? <Backdrop src={photo}>{page}</Backdrop> : page;
}

function Part({ title, lines }: { title: string; lines: Line[] }) {
  return (
    <section className="cred-part">
      <h2 className="cred-title display">
        <span className="tick" aria-hidden="true" />
        {title}
      </h2>
      <ul>
        {lines.map((line) => (
          <li key={line.title}>{line.link ? <Linked {...line} link={line.link} /> : <Words {...line} />}</li>
        ))}
      </ul>
    </section>
  );
}

function Words({ title, by, children }: Line & { children?: ReactNode }) {
  return (
    <span className="cred-words">
      <b>{title}</b>
      <span>{by}</span>
      {children}
    </span>
  );
}

/** A work with a page of its own: the whole line opens it, in the phone's browser. */
function Linked(line: Line & { link: string }) {
  const pressed = usePressed();
  return (
    <a
      href={line.link}
      target="_blank"
      rel="noreferrer"
      onClick={() => {
        sound.play("tap");
        haptic("light");
      }}
      {...pressed}
    >
      <Words {...line}>
        <small>{new URL(line.link).hostname.replace(/^www\./, "")}</small>
      </Words>
    </a>
  );
}
