import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { placeInGaps } from "./cues";
import { AdOverflowError, produceAd } from "./produce";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const dir = mkdtempSync(join(tmpdir(), "ad-produce-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const tone = (path: string, seconds: number) =>
  execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}:sample_rate=48000`, "-ac", "2", path], { stdio: "ignore" });

describe.skipIf(!hasFfmpeg)("produceAd", () => {
  const programme = join(dir, "p.wav");
  const synth = (seconds: number) => async (_t: string, out: string): Promise<void> => { tone(out, seconds); };

  it("builds the bundle from approved cues only", async () => {
    tone(programme, 12);
    const cues = placeInGaps([{ startSeconds: 1, text: "a", status: "approved" }, { startSeconds: 6, text: "b" }], [], 12);
    const res = await produceAd({ cues, programmePath: programme, synth: synth(1), workDir: join(dir, "w1"), outDir: join(dir, "o1"), title: "T" });
    expect(res.cuesUsed).toBe(1);
    expect(res.samples).toBe(12 * 48000);
    expect(existsSync(join(dir, "o1", "ad.m4a"))).toBe(true);
  });

  it("refuses overflowing cues before rendering, and refuses an empty selection", async () => {
    const cues = placeInGaps([{ startSeconds: 1, text: "liian pitkä", status: "approved" }], [{ startSeconds: 3, endSeconds: 12 }], 12);
    await expect(produceAd({ cues, programmePath: programme, synth: synth(4), workDir: join(dir, "w2"), outDir: join(dir, "o2"), title: "T" })).rejects.toBeInstanceOf(AdOverflowError);
    expect(existsSync(join(dir, "o2"))).toBe(false);
    await expect(produceAd({ cues: [], programmePath: programme, synth: synth(1), workDir: join(dir, "w3"), outDir: join(dir, "o3"), title: "T" })).rejects.toThrow(/approved/);
  });
});
