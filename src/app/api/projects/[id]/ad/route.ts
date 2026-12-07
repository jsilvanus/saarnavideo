import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/app/api/_lib/http";
import { validateCues, type AdCue } from "@/lib/ad/cues";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const track = await prisma.adTrack.findUnique({ where: { projectId: id } });
  return NextResponse.json({ cues: (track?.cues as AdCue[] | undefined) ?? [], updatedAt: track?.updatedAt ?? null });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = await prisma.project.findUnique({ where: { id }, select: { id: true } });
  if (!project) return jsonError("Project not found", 404);
  const body = (await request.json().catch(() => null)) as { cues?: AdCue[] } | null;
  if (!body || !Array.isArray(body.cues)) return jsonError("cues array required", 400);
  const errors = validateCues(body.cues);
  if (errors.length) return jsonError("Invalid cues", 400, { details: errors });
  const cues = body.cues as unknown as Prisma.InputJsonValue;
  const track = await prisma.adTrack.upsert({ where: { projectId: id }, create: { projectId: id, cues }, update: { cues } });
  return NextResponse.json({ cues: track.cues, updatedAt: track.updatedAt });
}
