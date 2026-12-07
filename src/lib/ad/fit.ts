import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { AdCue } from "./cues";
import { probeDuration } from "./ffmpeg";
import type { Synthesizer } from "./tts";

export const MAX_TEMPO = 1.15;

export type FittedCue = {
  cue: AdCue;
  wavPath: string;
  /** Natural duration of the synthesized voice. */
  naturalSeconds: number;
  /** atempo factor to apply (1 = none, at most MAX_TEMPO). */
  tempo: number;
  /** Duration after tempo. */
  seconds: number;
  /** True when the cue cannot fit its window even at MAX_TEMPO: the operator must shorten the text. */
  overflow: boolean;
};

/** Pure fit rule. `window` = maxEnd - start. */
export function fitTempo(naturalSeconds: number, windowSeconds: number): { tempo: number; overflow: boolean } {
  if (naturalSeconds <= windowSeconds) return { tempo: 1, overflow: false };
  const needed = naturalSeconds / windowSeconds;
  if (needed <= MAX_TEMPO) return { tempo: needed, overflow: false };
  return { tempo: MAX_TEMPO, overflow: true };
}

export async function synthesizeCues(
  cues: AdCue[],
  synth: Synthesizer,
  workDir: string,
  measure: (path: string) => Promise<number> = probeDuration,
): Promise<FittedCue[]> {
  await mkdir(workDir, { recursive: true });
  const out: FittedCue[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i]!;
    const wavPath = join(workDir, `cue-${String(i + 1).padStart(4, "0")}.wav`);
    await synth(cue.text, wavPath);
    const naturalSeconds = await measure(wavPath);
    const { tempo, overflow } = fitTempo(naturalSeconds, cue.maxEndSeconds - cue.startSeconds);
    out.push({ cue, wavPath, naturalSeconds, tempo, seconds: naturalSeconds / tempo, overflow });
  }
  return out;
}
