import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { GET, PUT } from "@/app/api/projects/[id]/ad/route";
import { POST as draft } from "@/app/api/projects/[id]/ad/draft/route";
import { GET as exportAd } from "@/app/api/projects/[id]/ad/export/route";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (method: string, body?: unknown) => new Request("http://app/x", { method, body: body === undefined ? undefined : JSON.stringify(body) });
let projectId = "";
let sourceId = "";

afterAll(async () => {
  if (projectId) await prisma.project.deleteMany({ where: { id: projectId } });
  if (sourceId) await prisma.source.deleteMany({ where: { id: sourceId } });
});

describe("audio description routes", () => {
  it("drafts from rundown events and the transcript, saves, reads and exports", async () => {
    const project = await prisma.project.create({ data: { title: "AD test", definition: {} } });
    projectId = project.id;
    const source = await prisma.source.create({
      data: { type: "UPLOAD", status: "AVAILABLE", originalName: "t.mp4", durationMs: 100_000, projects: { connect: { id: projectId } } },
    });
    sourceId = source.id;
    await prisma.transcriptSegment.create({ data: { sourceId, isActive: true, startSeconds: 20, endSeconds: 60, text: "puhetta" } });

    expect((await PUT(req("PUT", { cues: [] }), ctx("missing"))).status).toBe(404);
    expect((await draft(req("POST", {}), ctx(projectId))).status).toBe(400);

    const res = await draft(req("POST", { events: [{ item: "Alkusoitto", atSeconds: 2 }, { item: "Saarna", atSeconds: 30, variables: { preacher: "Pastori Matti" } }, { item: "???", atSeconds: 5 }], save: true }), ctx(projectId));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.skipped).toEqual(["???"]);
    expect(body.cues[0]).toMatchObject({ startSeconds: 2, maxEndSeconds: 20 });
    expect(body.cues[1]).toMatchObject({ startSeconds: 60, maxEndSeconds: 100, text: "Pastori Matti nousee saarnatuoliin." });

    const fromLog = await draft(
      req("POST", { history: [{ timestamp: "2026-12-06T10:00:05.000Z", type: "cue_fired", detail: { id: "alkusoitto", title: "Alkusoitto" } }], recordingStart: "2026-12-06T10:00:00.000Z" }),
      ctx(projectId),
    );
    expect((await fromLog.json()).cues[0]).toMatchObject({ startSeconds: 5, maxEndSeconds: 20 });
    expect((await draft(req("POST", { history: [] }), ctx(projectId))).status).toBe(400);

    const got = await (await GET(req("GET"), ctx(projectId))).json();
    expect(got.cues).toHaveLength(2);
    const bad = await PUT(req("PUT", { cues: [{ ...got.cues[0], text: "" }] }), ctx(projectId));
    expect(bad.status).toBe(400);
    expect((await exportAd(new Request("http://app/x?format=vtt"), ctx(projectId))).headers.get("content-type")).toContain("text/vtt");
    expect((await exportAd(new Request("http://app/x?format=zip"), ctx(projectId))).status).toBe(400);
  });
});
