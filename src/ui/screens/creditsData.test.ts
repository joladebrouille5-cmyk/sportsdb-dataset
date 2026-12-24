import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FONTS, LIBRARIES } from "./creditsData";

const manifest = (name: string) => JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8")) as { license: string };
const app = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
const cited = [...LIBRARIES, ...FONTS].flatMap((l) => l.packages);

describe("crédits", () => {
  it("citent chaque paquet que le jeu embarque, et les drapeaux", () => {
    expect([...cited].sort()).toEqual([...Object.keys(app.dependencies), "flag-icons"].sort());
  });
  it("donnent à chacun la licence de son paquet", () => {
    for (const line of [...LIBRARIES, ...FONTS]) {
      for (const name of line.packages) {
        const licence = manifest(name).license;
        const said = licence === "OFL-1.1" ? "SIL Open Font License 1.1" : licence.startsWith("Standard") ? "Licence GSAP sans frais" : licence;
        expect(line.licence, name).toBe(said);
      }
    }
  });
});
