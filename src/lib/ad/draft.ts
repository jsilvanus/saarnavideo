import { type SpeechSpan } from "./cues";

/** Active transcript segments to speech spans; touching spans closer than `joinSeconds` are merged. */
export function speechFromSegments(
  segments: { startSeconds: number; endSeconds: number }[],
  joinSeconds = 0.3,
): SpeechSpan[] {
  const sorted = [...segments].sort((a, b) => a.startSeconds - b.startSeconds);
  const out: SpeechSpan[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.startSeconds - last.endSeconds <= joinSeconds) last.endSeconds = Math.max(last.endSeconds, s.endSeconds);
    else out.push({ startSeconds: s.startSeconds, endSeconds: s.endSeconds });
  }
  return out;
}

export type PirundownHistoryEntry = { timestamp: string; type: string; detail?: unknown };

/**
 * pirundown fire log (`rundown.history` from GET /api/v1/rundown or /api/v1/status: newest first, at most 100
 * entries) to AD events. Only `cue_fired` entries count. `recordingStart` is the wall-clock time (ISO) of
 * second 0 of the recording; `offsetSeconds` shifts all events (e.g. stream delay). Events before the start are dropped.
 */
export function eventsFromHistory(
  history: PirundownHistoryEntry[],
  recordingStart: string,
  offsetSeconds = 0,
  variables?: Record<string, string>,
): { item: string; atSeconds: number; variables?: Record<string, string> }[] {
  const t0 = Date.parse(recordingStart);
  if (!Number.isFinite(t0)) throw new Error("recordingStart is not a valid ISO time");
  const out: { item: string; atSeconds: number; variables?: Record<string, string> }[] = [];
  for (const h of history) {
    if (h.type !== "cue_fired") continue;
    const d = (h.detail ?? {}) as { id?: string; title?: string };
    const at = (Date.parse(h.timestamp) - t0) / 1000 + offsetSeconds;
    if (!Number.isFinite(at) || at < 0) continue;
    const item = [d.title, d.id].filter(Boolean).join(" ");
    if (item) out.push({ item, atSeconds: at, ...(variables ? { variables } : {}) });
  }
  return out.sort((a, b) => a.atSeconds - b.atSeconds);
}
