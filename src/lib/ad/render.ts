import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { FittedCue } from "./fit";
import { probeDuration, probeSamples, run } from "./ffmpeg";

export const AD_SAMPLE_RATE = 48000;

export type RenderOptions = {
  /** Programme audio (the VOD's own audio). */
  programmePath: string;
  /** Exact length in samples at 48 kHz. Use samplesForDuration(await probeDuration(vod)). */
  totalSamples: number;
  fitted: FittedCue[];
  outPath: string;
  /** Programme level under the voice, dB (negative). Default -12. */
  duckDb?: number;
  ffmpeg?: string;
};

export function samplesForDuration(seconds: number): number {
  return Math.round(seconds * AD_SAMPLE_RATE);
}

/** Builds the ffmpeg arguments. Pure, so it is unit-testable without a binary. */
export function buildRenderArgs(o: RenderOptions): string[] {
  const rate = AD_SAMPLE_RATE;
  const total = o.totalSamples;
  const args = ["-y", "-i", o.programmePath];
  for (const f of o.fitted) args.push("-i", f.wavPath);
  const parts: string[] = [];
  parts.push(`[0:a]aformat=sample_rates=${rate}:channel_layouts=stereo[prog]`);
  const labels: string[] = [];
  o.fitted.forEach((f, i) => {
    const ms = Math.max(0, Math.round(f.cue.startSeconds * 1000));
    const tempo = f.tempo > 1.0001 ? `atempo=${f.tempo.toFixed(4)},` : "";
    parts.push(`[${i + 1}:a]${tempo}aformat=sample_rates=${rate}:channel_layouts=stereo,adelay=${ms}|${ms}[c${i}]`);
    labels.push(`[c${i}]`);
  });
  if (labels.length === 0) {
    parts.push(`[prog]apad=whole_len=${total},atrim=end_sample=${total},asetpts=N/SR/TB[out]`);
  } else {
    parts.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:dropout_transition=0[voice0]`);
    parts.push(`[voice0]apad=whole_len=${total},atrim=end_sample=${total}[voice]`);
    parts.push(`[voice]asplit=2[vsc][vmix]`);
    // The programme is ducked only while the voice is present (sidechain), by about -duckDb.
    const duck = Math.abs(o.duckDb ?? -12);
    const ratio = Math.max(2, Math.min(20, Math.round(Math.pow(10, duck / 20) * 1.5)));
    parts.push(`[prog][vsc]sidechaincompress=threshold=0.02:ratio=${ratio}:attack=20:release=400[ducked]`);
    parts.push(`[ducked][vmix]amix=inputs=2:normalize=0,apad=whole_len=${total},atrim=end_sample=${total},alimiter=limit=0.9,asetpts=N/SR/TB[out]`);
  }
  args.push("-filter_complex", parts.join(";"), "-map", "[out]", "-ar", String(rate), "-ac", "2", "-c:a", "pcm_s16le", o.outPath);
  return args;
}

export async function renderAd(o: RenderOptions): Promise<{ samples: number; seconds: number }> {
  await mkdir(dirname(o.outPath), { recursive: true });
  await run(o.ffmpeg ?? process.env.FFMPEG_PATH ?? "ffmpeg", buildRenderArgs(o));
  const samples = await probeSamples(o.outPath);
  if (samples !== o.totalSamples) throw new Error(`AD render length mismatch: ${samples} samples, expected ${o.totalSamples}`);
  return { samples, seconds: await probeDuration(o.outPath) };
}
