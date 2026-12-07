import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/app/api/_lib/http";
import { cuesFromRundown, type RundownEvent } from "@/lib/ad/templates";
import { speechFromSegments } from "@/lib/ad/draft";

/**
 * Drafts AD cues from pirundown fire events (item + seconds from the start of the recording) and the
 * project's active transcript. Body: { events, sourceId?, save? }. With save:true the draft replaces the track.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { events?: RundownEvent[]; sourceId?: string; save?: boolean } | null;
  if (!body || !Array.isArray(body.events)) return jsonError("events array required", 400);
  const source = await prisma.source.findFirst({
    where: { projects: { some: { id } }, ...(body.sourceId ? { id: body.sourceId } : {}) },
    orderBy: { createdAt: "asc" },
  });
  if (!source) return jsonError("Project has no source", 404);
  const durationSeconds = (source.durationMs ?? 0) / 1000;
  if (!(durationSeconds > 0)) return jsonError("Source duration unknown", 409);
  const segments = await prisma.transcriptSegment.findMany({ where: { sourceId: source.id, isActive: true }, orderBy: { startSeconds: "asc" } });
  const { cues, skipped } = cuesFromRundown(body.events, speechFromSegments(segments), durationSeconds);
  if (body.save) {
    const json = cues as unknown as Prisma.InputJsonValue;
    await prisma.adTrack.upsert({ where: { projectId: id }, create: { projectId: id, cues: json }, update: { cues: json } });
  }
  return NextResponse.json({ cues, skipped, saved: Boolean(body.save), transcriptSegments: segments.length });
}
