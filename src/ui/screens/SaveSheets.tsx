/** Everything that moves a whole save: copying it, importing one, starting over, and the one that could not be read. */
import { useEffect, useState } from "react";
import { useLayers } from "../../app/Layers";
import { useNav } from "../../app/nav";
import { exportSave, type Save } from "../../core/save";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { Button } from "../components/Button";
import { CrestView } from "../components/CrestView";
import { Sheet } from "../components/Sheet";
import { checkImport, freshStart, imported, sameName, type ImportCheck } from "./saveActions";
import "./save-sheets.css";

const figures = new Intl.NumberFormat("fr-FR");

/** Puts a text in the phone's clipboard. When the phone refuses, false: the text is then shown to be copied by hand. */
async function toClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Copies a save and says so; `shown` holds the text to copy by hand when the phone would not. */
export function useCopy() {
  const showToast = useLayers((s) => s.showToast);
  const [shown, setShown] = useState<string | null>(null);
  const copy = async (text: string, said: string) => {
    if (await toClipboard(text)) {
      sound.play("confirm");
      haptic("success");
      showToast(said);
    } else {
      sound.play("error");
      setShown(text);
    }
  };
  return { shown, copy, close: () => setShown(null) };
}

export function ByHandSheet({ text, onClose }: { text: string | null; onClose(): void }) {
  return (
    <Sheet open={text !== null} onClose={onClose} title="À la main">
      <p className="save-words">Le téléphone n’a pas voulu copier. Sélectionne tout le texte, puis copie-le.</p>
      <textarea className="save-text" readOnly value={text ?? ""} rows={6} aria-label="Sauvegarde" onFocus={(e) => e.target.select()} />
    </Sheet>
  );
}

/** Writes a save over the player's and restarts the game on it, so that nothing of the old one stays in memory. */
async function restartOn(next: Save): Promise<void> {
  if (await useGame.getState().replaceSave(next)) {
    window.location.reload();
    return;
  }
  sound.play("error");
  haptic("warning");
  useLayers.getState().showToast("Le téléphone n’a pas pu écrire. Rien n’a changé.");
}

export function ImportSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const current = useGame((s) => s.save.club?.name);
  const [text, setText] = useState("");
  const [check, setCheck] = useState<ImportCheck | null>(null);
  useEffect(() => {
    if (open) return;
    setText("");
    setCheck(null);
  }, [open]);

  const read = () => {
    const result = checkImport(text);
    setCheck(result);
    if (result.ok) return;
    sound.play("error");
    haptic("warning");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Importer">
      {check?.ok ? (
        <div className="save-found">
          <div className="save-club">
            <CrestView crest={check.club.crest} size={64} />
            <div>
              <p className="save-club-name display">{check.club.name}</p>
              <p className="save-club-figures num">
                Division {check.division} · {figures.format(check.cards)} cartes · {figures.format(check.coins)} pièces
              </p>
            </div>
          </div>
          <p className="save-words">Ce club remplacera {current} sur ce téléphone.</p>
          <Button kind="primary" haptic="heavy" onPress={() => void restartOn(imported(useGame.getState().save, check.save))}>
            Remplacer mon club
          </Button>
          <Button kind="quiet" sfx="back" onPress={onClose}>
            Annuler
          </Button>
        </div>
      ) : (
        <div className="save-form">
          <p className="save-words">Colle le texte d’une sauvegarde copiée depuis le jeu.</p>
          <textarea
            className="save-text"
            value={text}
            rows={5}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Texte de la sauvegarde"
            data-wrong={check ? "" : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setCheck(null);
            }}
          />
          {check && <p className="save-wrong" role="alert">{check.reason}</p>}
          <Button kind="secondary" disabled={text.trim() === ""} onPress={read}>
            Vérifier
          </Button>
        </div>
      )}
    </Sheet>
  );
}

/** Starting over, asked twice: the second time by typing the club's name. */
export function RestartSheet({ open, onClose, onCopy }: { open: boolean; onClose(): void; onCopy(): void }) {
  const name = useGame((s) => s.save.club?.name ?? "");
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) return;
    setStep(1);
    setTyped("");
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} title="Recommencer">
      {step === 1 ? (
        <div key="ask" className="save-form">
          <p className="save-words">Ton club, tes cartes, tes pièces et ta saison seront effacés de ce téléphone.</p>
          <Button kind="secondary" onPress={onCopy}>Copier ma sauvegarde d’abord</Button>
          <Button kind="secondary" className="save-danger" onPress={() => setStep(2)}>Continuer</Button>
          <Button kind="quiet" sfx="back" onPress={onClose}>Garder mon club</Button>
        </div>
      ) : (
        <div key="sure" className="save-form">
          <p className="save-words">
            Pour confirmer, tape le nom du club&nbsp;: <b>{name}</b>
          </p>
          <input
            className="save-name"
            value={typed}
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Nom du club"
            onChange={(e) => setTyped(e.target.value)}
          />
          <Button
            kind="secondary"
            className="save-danger"
            haptic="heavy"
            disabled={!sameName(typed, name)}
            onPress={() => void restartOn(freshStart(useGame.getState().save, Date.now()))}
          >
            Tout effacer
          </Button>
          <Button kind="quiet" sfx="back" onPress={onClose}>Garder mon club</Button>
        </div>
      )}
    </Sheet>
  );
}

export const exportText = (): string => exportSave(useGame.getState().save);

const BROKEN = "sauvegarde-abimee";

/** A save that could not be read is said once, at the launch that found it, with the way to keep it. */
export function BrokenSaveNotice() {
  const broken = useGame((s) => s.brokenSave);
  const read = useGame((s) => s.save.seen.includes(BROKEN));
  const started = useNav((s) => s.stack[s.stack.length - 1]!.id !== "boot");
  const { shown, copy, close } = useCopy();
  const dismiss = () => {
    const { save, update } = useGame.getState();
    if (!save.seen.includes(BROKEN)) update((s) => ({ ...s, seen: [...s.seen, BROKEN] }));
  };
  return (
    <>
      <Sheet open={started && broken !== null && !read} onClose={dismiss} title="Sauvegarde">
        <div className="save-form">
          <p className="save-words">Ta sauvegarde n’a pas pu être lue&nbsp;: elle est mise de côté, copie-la pour la garder.</p>
          <Button kind="secondary" onPress={() => void copy(broken!, "Ancienne sauvegarde copiée.")}>
            Copier l’ancienne sauvegarde
          </Button>
          <Button kind="quiet" sfx="back" onPress={dismiss}>Plus tard, dans les réglages</Button>
        </div>
      </Sheet>
      <ByHandSheet text={shown} onClose={close} />
    </>
  );
}
