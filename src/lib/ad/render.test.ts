import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { placeInGaps } from "./cues";
import { fitTempo, MAX_TEMPO, synthesizeCues } from "./fit";
import { probeDuration } from "./ffmpeg";
import { buildRenderArgs, renderAd, samplesForDuration } from "./render";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const dir = mkdtempSync(join(tmpdir(), "ad-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function tone(path: string, hz: number, seconds: number) {
  execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", `sine=frequency=${hz}:duration=${seconds}:sample_rate=44100`, "-ac", "2", path], { stdio: "ignore" });
}

describe("fitTempo", () => {
  it("keeps cues that fit, speeds up slightly, flags overflow", () => {
    expect(fitTempo(3, 5)).toEqual({ tempo: 1, overflow: false });
    expect(fitTempo(5.5, 5).tempo).toBeCloseTo(1.1);
    expect(fitTempo(5.5, 5).overflow).toBe(false);
    expect(fitTempo(8, 5)).toEqual({ tempo: MAX_TEMPO, overflow: true });
  });
});

describe("buildRenderArgs", () => {
  it("delays each cue and forces the exact length", () => {
    const cues = placeInGaps([{ startSeconds: 6, text: "a" }], [], 20);
    const args = buildRenderArgs({
      programmePath: "p.wav",
      totalSamples: 960000,
      fitted: [{ cue: cues[0]!, wavPath: "c.wav", naturalSeconds: 2, tempo: 1, seconds: 2, overflow: false }],
      outPath: "o.wav",
    });
    const graph = args[args.indexOf("-filter_complex") + 1]!;
    expect(graph).toContain("adelay=6000|6000");
    expect(graph).toContain("atrim=end_sample=960000");
    expect(graph).toContain("sidechaincompress");
  });
});

describe.skipIf(!hasFfmpeg)("renderAd with real ffmpeg", () => {
  it("renders exactly the programme length and keeps the voice in the gap", async () => {
    const programme = join(dir, "programme.wav");
    tone(programme, 220, 10.3337);
    const cues = placeInGaps([{ startSeconds: 2, text: "yksi" }, { startSeconds: 6, text: "kaksi" }], [{ startSeconds: 0, endSeconds: 1 }], 10.3337);
    const fakeSynth = async (_t: string, out: string) => tone(out, 880, 1.5);
    const fitted = await synthesizeCues(cues, fakeSynth, join(dir, "cues"));
    expect(fitted.every((f) => !f.overflow)).toBe(true);
    const total = samplesForDuration(await probeDuration(programme));
    const out = join(dir, "ad.wav");
    const res = await renderAd({ programmePath: programme, totalSamples: total, fitted, outPath: out });
    expect(res.samples).toBe(total);
    expect(Math.abs(total - 10.3337 * 48000)).toBeLessThan(2);
  });
});
