/**
 * Audio description (AD) cues: timed Finnish text describing visual events.
 * See docs/AUDIO_DESCRIPTION.md. A cue may only speak in a speech gap, so every
 * cue has a latest end (`maxEndSeconds`) taken from the start of the next speech.
 */
import { formatVtt, parseVtt } from "../captions";

export type AdCueSource = "template" | "operator" | "llm";
export type AdCueStatus = "draft" | "approved";

export type AdCue = {
  startSeconds: number;
  /** Latest end: the voice must be finished by then (start of the next speech). */
  maxEndSeconds: number;
  text: string;
  source: AdCueSource;
  status: AdCueStatus;
};

export type SpeechSpan = { startSeconds: number; endSeconds: number };

/** Characters of Finnish TTS that fit in one second at normal rate (estimate, editor budget only). */
export const AD_CHARS_PER_SECOND = 14;

export function budgetChars(cue: Pick<AdCue, "startSeconds" | "maxEndSeconds">): number {
  return Math.max(0, Math.floor((cue.maxEndSeconds - cue.startSeconds) * AD_CHARS_PER_SECOND));
}

export function validateCues(cues: AdCue[]): string[] {
  const errors: string[] = [];
  cues.forEach((cue, i) => {
    const n = i + 1;
    if (!Number.isFinite(cue.startSeconds) || cue.startSeconds < 0) errors.push(`cue ${n}: bad start`);
    if (!(cue.maxEndSeconds > cue.startSeconds)) errors.push(`cue ${n}: maxEnd must be after start`);
    if (!cue.text.trim()) errors.push(`cue ${n}: empty text`);
    if (i > 0 && cue.startSeconds < cues[i - 1]!.maxEndSeconds) errors.push(`cue ${n}: overlaps the previous cue's window`);
  });
  return errors;
}

/**
 * Silent spans between speech spans, at least `minGapSeconds` long, within [0, durationSeconds].
 */
export function speechGaps(speech: SpeechSpan[], durationSeconds: number, minGapSeconds = 1): SpeechSpan[] {
  const sorted = [...speech].sort((a, b) => a.startSeconds - b.startSeconds);
  const gaps: SpeechSpan[] = [];
  let cursor = 0;
  for (const s of sorted) {
    if (s.startSeconds - cursor >= minGapSeconds) gaps.push({ startSeconds: cursor, endSeconds: s.startSeconds });
    cursor = Math.max(cursor, s.endSeconds);
  }
  if (durationSeconds - cursor >= minGapSeconds) gaps.push({ startSeconds: cursor, endSeconds: durationSeconds });
  return gaps;
}

/**
 * Fills `maxEndSeconds` for cues given only a start: the start of the next speech after it
 * (or the end of the recording). A start that lies inside speech is moved to the end of that speech.
 */
export function placeInGaps(
  cues: { startSeconds: number; text: string; source?: AdCueSource; status?: AdCueStatus }[],
  speech: SpeechSpan[],
  durationSeconds: number,
): AdCue[] {
  const sorted = [...speech].sort((a, b) => a.startSeconds - b.startSeconds);
  return cues.map((c) => {
    let start = c.startSeconds;
    for (const s of sorted) if (start >= s.startSeconds && start < s.endSeconds) start = s.endSeconds;
    const next = sorted.find((s) => s.startSeconds > start);
    return {
      startSeconds: start,
      maxEndSeconds: next ? next.startSeconds : durationSeconds,
      text: c.text,
      source: c.source ?? "operator",
      status: c.status ?? "draft",
    };
  });
}

export function cuesToJson(cues: AdCue[]): string {
  return JSON.stringify({ version: 1, cues }, null, 2) + "\n";
}

export function cuesFromJson(json: string): AdCue[] {
  const data = JSON.parse(json) as { version?: number; cues?: AdCue[] };
  if (data.version !== 1 || !Array.isArray(data.cues)) throw new Error("not an AD cue file (version 1)");
  return data.cues;
}

/** VTT copy for reading; cue window = start to latest end. */
export function cuesToVtt(cues: AdCue[]): string {
  return formatVtt(cues.map((c) => ({ startSeconds: c.startSeconds, endSeconds: c.maxEndSeconds, text: c.text })));
}

export function cuesFromVtt(vtt: string): AdCue[] {
  return parseVtt(vtt).map((s) => ({
    startSeconds: s.startSeconds,
    maxEndSeconds: s.endSeconds,
    text: s.text,
    source: "operator" as const,
    status: "draft" as const,
  }));
}
