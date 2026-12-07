/**
 * TTS adapter for audio description. Offline Piper, same engine and env style as piprogram
 * (https://github.com/rhasspy/piper, Finnish voice `fi_FI-harri-medium`). Piper and the voice files are
 * not bundled and not committed: install the binary, put `<voice>.onnx` + `<voice>.onnx.json` in a directory.
 */
import { spawn } from "node:child_process";
import { join } from "node:path";

/** Writes a WAV file for `text` to `outPath`. */
export type Synthesizer = (text: string, outPath: string) => Promise<void>;

export type PiperConfig = { binary: string; modelDir: string; voice: string; timeoutMs: number };

export function piperConfigFromEnv(env: NodeJS.ProcessEnv = process.env): PiperConfig | null {
  const modelDir = env.AD_TTS_MODEL_DIR?.trim();
  if (!modelDir) return null;
  return {
    binary: env.AD_TTS_PIPER?.trim() || "piper",
    modelDir,
    voice: env.AD_TTS_VOICE?.trim() || "fi_FI-harri-medium",
    timeoutMs: Number(env.AD_TTS_TIMEOUT_MS) || 30_000,
  };
}

export function createPiperSynthesizer(config: PiperConfig): Synthesizer {
  return (text, outPath) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(config.binary, ["--model", join(config.modelDir, `${config.voice}.onnx`), "--output_file", outPath], {
        stdio: ["pipe", "ignore", "pipe"],
      });
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error(`piper timed out after ${config.timeoutMs} ms`));
      }, config.timeoutMs);
      child.stderr.on("data", (d) => (stderr += String(d)));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`piper exited with ${code}: ${stderr.trim()}`));
      });
      child.stdin.end(text + "\n");
    });
}
