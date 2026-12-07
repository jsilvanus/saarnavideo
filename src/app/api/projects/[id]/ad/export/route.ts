import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/app/api/_lib/http";
import { cuesToJson, cuesToVtt, type AdCue } from "@/lib/ad/cues";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const format = new URL(request.url).searchParams.get("format") ?? "vtt";
  if (format !== "vtt" && format !== "json") return jsonError("format must be vtt or json", 400);
  const track = await prisma.adTrack.findUnique({ where: { projectId: id } });
  if (!track) return jsonError("No audio description track", 404);
  const cues = track.cues as unknown as AdCue[];
  const body = format === "vtt" ? cuesToVtt(cues) : cuesToJson(cues);
  return new NextResponse(body, {
    headers: {
      "Content-Type": format === "vtt" ? "text/vtt; charset=utf-8" : "application/json",
      "Content-Disposition": `attachment; filename="ad-${id}.${format}"`,
    },
  });
}
