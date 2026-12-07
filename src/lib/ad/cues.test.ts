import { describe, expect, it } from "vitest";
import { budgetChars, cuesFromJson, cuesFromVtt, cuesToJson, cuesToVtt, placeInGaps, speechGaps, validateCues } from "./cues";

describe("AD cues", () => {
  const speech = [
    { startSeconds: 0, endSeconds: 5 },
    { startSeconds: 12, endSeconds: 30 },
  ];
  it("finds speech gaps", () => {
    expect(speechGaps(speech, 40, 1)).toEqual([
      { startSeconds: 5, endSeconds: 12 },
      { startSeconds: 30, endSeconds: 40 },
    ]);
    expect(speechGaps(speech, 30.5, 1)).toHaveLength(1);
  });
  it("places cues in gaps and moves starts out of speech", () => {
    const [a, b] = placeInGaps([{ startSeconds: 6, text: "a" }, { startSeconds: 3, text: "b" }], speech, 40);
    expect(a).toMatchObject({ startSeconds: 6, maxEndSeconds: 12, source: "operator", status: "draft" });
    expect(b).toMatchObject({ startSeconds: 5, maxEndSeconds: 12 });
  });
  it("last cue runs to the end of the recording", () => {
    expect(placeInGaps([{ startSeconds: 31, text: "x" }], speech, 40)[0]!.maxEndSeconds).toBe(40);
  });
  it("budget is characters per second of the window", () => {
    expect(budgetChars({ startSeconds: 5, maxEndSeconds: 12 })).toBe(98);
  });
  it("validates", () => {
    const cues = placeInGaps([{ startSeconds: 6, text: "ok" }], speech, 40);
    expect(validateCues(cues)).toEqual([]);
    expect(validateCues([{ ...cues[0]!, text: " " }])).toHaveLength(1);
    expect(validateCues([cues[0]!, { ...cues[0]!, startSeconds: 7 }])[0]).toMatch(/overlaps/);
  });
  it("round-trips JSON and VTT", () => {
    const cues = placeInGaps([{ startSeconds: 6, text: "Pappi nousee saarnatuoliin." }], speech, 40);
    expect(cuesFromJson(cuesToJson(cues))).toEqual(cues);
    const vtt = cuesToVtt(cues);
    expect(vtt).toContain("00:00:06.000 --> 00:00:12.000");
    expect(cuesFromVtt(vtt)[0]).toMatchObject({ startSeconds: 6, maxEndSeconds: 12, text: "Pappi nousee saarnatuoliin." });
    expect(() => cuesFromJson("{}")).toThrow();
  });
});
