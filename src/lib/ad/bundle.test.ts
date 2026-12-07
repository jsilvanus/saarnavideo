import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { makeOperatorBundle } from "./bundle";
import { placeInGaps } from "./cues";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const dir = mkdtempSync(join(tmpdir(), "ad-bundle-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(!hasFfmpeg)("operator bundle", () => {
  it("writes m4a, wav, text copies and steps", async () => {
    const wav = join(dir, "ad.wav");
    execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=3:sample_rate=48000", "-ac", "2", wav], { stdio: "ignore" });
    const cues = placeInGaps([{ startSeconds: 1, text: "Pappi nousee saarnatuoliin." }], [], 3);
    const res = await makeOperatorBundle({ dir: join(dir, "out"), wavPath: wav, cues, title: "Messu" });
    for (const f of res.files) expect(existsSync(join(dir, "out", f))).toBe(true);
    expect(readFileSync(join(dir, "out", "UPLOAD.md"), "utf8")).toContain("Descriptive audio");
    expect(res.seconds).toBeCloseTo(3, 1);
  });
});
