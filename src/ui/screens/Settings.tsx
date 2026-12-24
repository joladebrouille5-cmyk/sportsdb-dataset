import { useEffect, useState, type ReactNode } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import type { Settings as Values } from "../../core/save";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { usePhoneReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { TopBar } from "../components/TopBar";
import { ByHandSheet, exportText, ImportSheet, RestartSheet, useCopy } from "./SaveSheets";
import { Entry, Level, Speeds, Switch } from "./settingsControls";
import "./settings.css";

/** The stadium behind the settings. */
const BACKDROP = 9;

export function Settings() {
  const go = useNav((s) => s.go);
  const catalog = useGame((s) => s.catalog);
  const photo = catalog?.backdrops[BACKDROP % catalog.backdrops.length];
  const page = (
    <div className="set">
      <TopBar title="Réglages" onBack={() => go({ t: "pop" })} />
      <Page />
    </div>
  );
  return photo ? <Backdrop src={photo}>{page}</Backdrop> : page;
}

function Page() {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const settings = useGame((s) => s.save.settings);
  const broken = useGame((s) => s.brokenSave);
  const phoneStill = usePhoneReducedMotion();
  const { shown, copy, close } = useCopy();
  const [sheet, setSheet] = useState<"import" | "restart" | null>(null);

  const change = (next: Partial<Values>) =>
    useGame.getState().update((s) => ({ ...s, settings: { ...s.settings, ...next } }));

  // The ground is heard while its level is set.
  useEffect(() => {
    if (entered) sound.ambience("menu", 700);
  }, [entered]);
  useEffect(() => () => sound.ambience(null, 700), []);

  const copySave = () => void copy(exportText(), "Sauvegarde copiée. Colle-la dans une note pour la garder.");

  return (
    <div className="set-scroll" data-settings-ready="">
      <Group title="Son">
        <Level
          label="Ambiance"
          value={settings.ambience}
          onChange={(ambience) => change({ ambience })}
          onRelease={() => {
            sound.swell(1.6, 250);
            setTimeout(() => sound.swell(1, 900), 700);
          }}
        />
        <Level label="Effets" value={settings.sfx} onChange={(sfx) => change({ sfx })} onRelease={() => sound.play("confirm")} />
      </Group>
      <Group title="En jeu">
        <Switch
          label="Vibrations"
          on={settings.haptics}
          onChange={(haptics) => {
            change({ haptics });
            if (haptics) haptic("success");
          }}
        />
        <Switch
          label="Réduire les animations"
          on={settings.reduceMotion || phoneStill}
          locked={phoneStill}
          note={phoneStill ? "Demandé par le réglage du téléphone" : undefined}
          onChange={(reduceMotion) => {
            change({ reduceMotion });
            haptic("selection");
          }}
        />
        <Speeds value={settings.speed} onChange={(speed) => change({ speed })} />
      </Group>
      <Group title="Sauvegarde">
        <Entry note="Le texte à garder pour retrouver ton club" onPress={copySave}>Copier ma sauvegarde</Entry>
        <Entry note="À partir d’un texte copié" onPress={() => setSheet("import")}>Importer une sauvegarde</Entry>
        {broken !== null && (
          <Entry note="Celle qui n’a pas pu être lue" onPress={() => void copy(broken, "Sauvegarde abîmée copiée.")}>
            Copier la sauvegarde abîmée
          </Entry>
        )}
        <Entry tone="danger" note="Efface le club de ce téléphone" onPress={() => setSheet("restart")}>Recommencer</Entry>
      </Group>
      <div className="set-group set-group--last mat-ink grain">
        <Entry onPress={() => go({ t: "push", s: { id: "credits" } })}>Crédits</Entry>
      </div>
      <ImportSheet open={sheet === "import"} onClose={() => setSheet(null)} />
      <RestartSheet open={sheet === "restart"} onClose={() => setSheet(null)} onCopy={copySave} />
      <ByHandSheet text={shown} onClose={close} />
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="set-group mat-ink grain">
      <h2 className="set-title display">
        <span className="tick" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}
