import { describe, expect, it } from "vitest";
import { validateCues } from "./cues";
import { cuesFromRundown, templateFor } from "./templates";

describe("AD templates", () => {
  it("matches Finnish liturgical items", () => {
    expect(templateFor("Evankeliumi")).toMatch(/lukupulpetista/);
    expect(templateFor("alkusiunaus")).toMatch(/ristinmerkin/);
    expect(templateFor("Tuntematon kohta")).toBeNull();
  });
  it("fills the preacher or falls back to Pappi", () => {
    expect(templateFor("Saarna", { preacher: "Pastori Matti" })).toBe("Pastori Matti nousee saarnatuoliin.");
    expect(templateFor("Saarna")).toBe("Pappi nousee saarnatuoliin.");
  });
  it("makes draft cues in gaps and reports skipped items", () => {
    const speech = [{ startSeconds: 20, endSeconds: 60 }];
    const { cues, skipped } = cuesFromRundown(
      [
        { item: "saarna", atSeconds: 30 },
        { item: "alkusoitto", atSeconds: 2 },
        { item: "mainos", atSeconds: 5 },
      ],
      speech,
      100,
    );
    expect(skipped).toEqual(["mainos"]);
    expect(cues.map((c) => c.source)).toEqual(["template", "template"]);
    expect(cues[0]).toMatchObject({ startSeconds: 2, maxEndSeconds: 20, status: "draft" });
    expect(cues[1]!.startSeconds).toBe(60);
    expect(validateCues(cues)).toEqual([]);
  });
});
