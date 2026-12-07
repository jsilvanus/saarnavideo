import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { createMediaStoreFromEnv } from "../src/lib/media-store";
import { resolveLocalFile } from "../src/worker/media-io";
import { AdOverflowError, produceAd } from "../src/lib/ad/produce";
import { createPiperSynthesizer, piperConfigFromEnv } from "../src/lib/ad/tts";
import type { AdCue } from "../src/lib/ad/cues";

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const projectId = opt("project");
const out = opt("out");
if (!projectId || !out) {
  console.error("Usage: npm run ad:render -- --project <id> --out <dir> [--source <sourceId>] [--drafts] [--duck-db -12]\n"
    + "Needs AD_TTS_MODEL_DIR (Piper voice files), ffmpeg/ffprobe, and the usual DATABASE_URL / MEDIA_* settings.");
  process.exit(2);
}
const piper = piperConfigFromEnv();
if (!piper) {
  console.error("AD_TTS_MODEL_DIR is not set (directory with <voice>.onnx and <voice>.onnx.json).");
  process.exit(2);
}
const track = await prisma.adTrack.findUnique({ where: { projectId } });
if (!track) { console.error("Project has no audio description track."); process.exit(1); }
const project = await prisma.project.findUnique({ where: { id: projectId }, select: { title: true } });
const source = await prisma.source.findFirst({ where: { projects: { some: { id: projectId } }, ...(opt("source") ? { id: opt("source") } : {}) }, orderBy: { createdAt: "asc" } });
if (!source?.storagePath) { console.error("Project has no stored source file."); process.exit(1); }
const store = await createMediaStoreFromEnv();
const programmePath = await resolveLocalFile(store, process.env.MEDIA_ROOT ?? "/data/media", source.storagePath);
try {
  const result = await produceAd({
    cues: track.cues as unknown as AdCue[],
    programmePath,
    synth: createPiperSynthesizer(piper),
    workDir: await mkdtemp(path.join(tmpdir(), "ad-render-")),
    outDir: path.resolve(out),
    title: project?.title ?? projectId,
    includeDrafts: args.includes("--drafts"),
    duckDb: opt("duck-db") ? Number(opt("duck-db")) : undefined,
  });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  if (error instanceof AdOverflowError) console.error(`${error.message}\n${error.overflowing.map((o) => `#${o.index + 1} ${o.naturalSeconds.toFixed(1)} s > ${o.windowSeconds.toFixed(1)} s: ${o.text}`).join("\n")}`);
  else console.error(error);
  process.exitCode = 1;
}
await prisma.$disconnect();
