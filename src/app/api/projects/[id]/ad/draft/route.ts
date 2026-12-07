import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/app/api/_lib/http";
import { cuesFromRundown, type RundownEvent } from "@/lib/ad/templates";
import { eventsFromHistory, speechFromSegments, type PirundownHistoryEntry } from "@/lib/ad/draft";

/**
 * Drafts AD cues from pirundown fire events (item + seconds from the start of the recording) and the
 * project's active transcript. Body: { events | (history + recordingStart [+ offsetSeconds, variables]), sourceId?, save? }.
 * `history` is pirundown's fire log (rundown.history). With save:true the draft replaces the track.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    events?: RundownEvent[];
    history?: PirundownHistoryEntry[];
    recordingStart?: string;
    offsetSeconds?: number;
    variables?: Record<string, string>;
    sourceId?: string;
    save?: boolean;
  } | null;
  let events = body?.events;
  if (body && !events && Array.isArray(body.history)) {
    if (typeof body.recordingStart !== "string") return jsonError("recordingStart (ISO time of second 0) required with history", 400);
    try {
      events = eventsFromHistory(body.history, body.recordingStart, body.offsetSeconds ?? 0, body.variables);
    } catch (error) {
      return jsonError((error as Error).message, 400);
    }
  }
  if (!body || !Array.isArray(events)) return jsonError("events array, or history with recordingStart, required", 400);
  const source = await prisma.source.findFirst({
    where: { projects: { some: { id } }, ...(body.sourceId ? { id: body.sourceId } : {}) },
    orderBy: { createdAt: "asc" },
  });
  if (!source) return jsonError("Project has no source", 404);
  const durationSeconds = (source.durationMs ?? 0) / 1000;
  if (!(durationSeconds > 0)) return jsonError("Source duration unknown", 409);
  const segments = await prisma.transcriptSegment.findMany({ where: { sourceId: source.id, isActive: true }, orderBy: { startSeconds: "asc" } });
  const { cues, skipped } = cuesFromRundown(events, speechFromSegments(segments), durationSeconds);
  if (body.save) {
    const json = cues as unknown as Prisma.InputJsonValue;
    await prisma.adTrack.upsert({ where: { projectId: id }, create: { projectId: id, cues: json }, update: { cues: json } });
  }
  return NextResponse.json({ cues, skipped, saved: Boolean(body.save), transcriptSegments: segments.length });
}
