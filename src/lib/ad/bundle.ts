import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cuesToJson, cuesToVtt, type AdCue } from "./cues";
import { probeDuration, run } from "./ffmpeg";

export type BundleResult = { dir: string; files: string[]; seconds: number };

/**
 * Folder the operator uploads from: ad.m4a (upload this), ad.wav (master), cues.vtt and cues.json
 * (text copy for reading), UPLOAD.md (steps). No Studio API exists; the upload is manual.
 */
export async function makeOperatorBundle(o: {
  dir: string;
  wavPath: string;
  cues: AdCue[];
  title: string;
  ffmpeg?: string;
}): Promise<BundleResult> {
  await mkdir(o.dir, { recursive: true });
  const m4a = join(o.dir, "ad.m4a");
  await run(o.ffmpeg ?? process.env.FFMPEG_PATH ?? "ffmpeg", ["-y", "-i", o.wavPath, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", m4a]);
  await copyFile(o.wavPath, join(o.dir, "ad.wav"));
  await writeFile(join(o.dir, "cues.vtt"), cuesToVtt(o.cues));
  await writeFile(join(o.dir, "cues.json"), cuesToJson(o.cues));
  const seconds = await probeDuration(o.wavPath);
  const mm = Math.floor(seconds / 60);
  const ss = String(Math.round(seconds % 60)).padStart(2, "0");
  await writeFile(
    join(o.dir, "UPLOAD.md"),
    `# Audio description: ${o.title}

Length: ${mm}:${ss} (must match the video).

1. Listen to ad.m4a on headphones first (voice in gaps, programme audible, no clipping).
2. YouTube Studio > the video > Subtitles (Languages) > Finnish row > Descriptive audio > Add.
3. Upload ad.m4a (ad.wav also works) and Publish.
4. If the row is missing, the channel does not have multi-language audio yet.

Help: https://support.google.com/youtube/answer/16166822
`,
  );
  return { dir: o.dir, files: ["ad.m4a", "ad.wav", "cues.vtt", "cues.json", "UPLOAD.md"], seconds };
}
