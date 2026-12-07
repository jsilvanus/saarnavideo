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
