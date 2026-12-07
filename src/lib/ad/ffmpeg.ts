import { execFile } from "node:child_process";

export function run(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${bin} failed: ${String(stderr).trim().slice(-800)}`));
      else resolve(String(stdout));
    });
  });
}

/** Duration in seconds of the first audio stream (container duration as fallback). */
export async function probeDuration(path: string, ffprobe = process.env.FFPROBE_PATH || "ffprobe"): Promise<number> {
  const out = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path]);
  const d = Number(out.trim());
  if (!Number.isFinite(d)) throw new Error(`cannot read duration of ${path}`);
  return d;
}

/** Exact sample count of the first audio stream (decodes the file; for WAV this is the header value). */
export async function probeSamples(path: string, ffprobe = process.env.FFPROBE_PATH || "ffprobe"): Promise<number> {
  const out = await run(ffprobe, ["-v", "error", "-count_frames", "-select_streams", "a:0", "-show_entries", "stream=nb_read_frames,duration_ts", "-of", "json", path]);
  const s = (JSON.parse(out) as { streams: { nb_read_frames?: string; duration_ts?: number }[] }).streams[0];
  const n = Number(s?.duration_ts ?? s?.nb_read_frames);
  if (!Number.isFinite(n)) throw new Error(`cannot read sample count of ${path}`);
  return n;
}
