import { join } from "node:path";
import { makeOperatorBundle, type BundleResult } from "./bundle";
import type { AdCue } from "./cues";
import { probeDuration } from "./ffmpeg";
import { synthesizeCues } from "./fit";
import { renderAd, samplesForDuration } from "./render";
import type { Synthesizer } from "./tts";

export class AdOverflowError extends Error {
  constructor(public readonly overflowing: { index: number; text: string; naturalSeconds: number; windowSeconds: number }[]) {
    super(`${overflowing.length} cue(s) do not fit their window even at the maximum speed-up: ${overflowing.map((o) => `#${o.index + 1}`).join(", ")}`);
  }
}

/**
 * Cues -> TTS -> fit -> exact-length ducked mix -> operator bundle. Only approved cues are used unless
 * `includeDrafts`. Throws AdOverflowError (before rendering) when a cue cannot fit; the operator shortens it.
 */
export async function produceAd(o: {
  cues: AdCue[];
  programmePath: string;
  synth: Synthesizer;
  workDir: string;
  outDir: string;
  title: string;
  includeDrafts?: boolean;
  duckDb?: number;
}): Promise<BundleResult & { cuesUsed: number; samples: number }> {
  const cues = o.cues.filter((c) => o.includeDrafts || c.status === "approved");
  if (!cues.length) throw new Error("no approved cues (approve cues in the editor, or include drafts)");
  const fitted = await synthesizeCues(cues, o.synth, join(o.workDir, "cues"));
  const overflowing = fitted
    .map((f, index) => ({ f, index }))
    .filter(({ f }) => f.overflow)
    .map(({ f, index }) => ({ index, text: f.cue.text, naturalSeconds: f.naturalSeconds, windowSeconds: f.cue.maxEndSeconds - f.cue.startSeconds }));
  if (overflowing.length) throw new AdOverflowError(overflowing);
  const total = samplesForDuration(await probeDuration(o.programmePath));
  const wavPath = join(o.workDir, "ad.wav");
  const rendered = await renderAd({ programmePath: o.programmePath, totalSamples: total, fitted, outPath: wavPath, duckDb: o.duckDb });
  const bundle = await makeOperatorBundle({ dir: o.outDir, wavPath, cues, title: o.title });
  return { ...bundle, cuesUsed: cues.length, samples: rendered.samples };
}
