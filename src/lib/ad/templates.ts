/**
 * Draft AD cue text for the Lutheran service order, from pirundown items.
 * Pure: the caller supplies when each item was fired (pirundown fire log, or the operator's marks).
 * Every cue is a draft with source "template"; the operator edits and approves (docs/AUDIO_DESCRIPTION.md).
 */
import { placeInGaps, type AdCue, type SpeechSpan } from "./cues";

export type RundownEvent = {
  /** pirundown item id or title (matched case-insensitively against the rules). */
  item: string;
  /** Seconds from the start of the recording. */
  atSeconds: number;
  /** Optional variables, e.g. { preacher: "Pastori Matti" }. */
  variables?: Record<string, string>;
};

type Rule = { match: RegExp; text: string };

/** Order matters: first match wins. `{preacher}` and similar are filled from variables, else the placeholder text is dropped. */
export const AD_TEMPLATES: Rule[] = [
  { match: /alkusoitto|preludi/i, text: "Urkuri soittaa alkusoiton. Seurakunta odottaa jumalanpalveluksen alkua." },
  { match: /alkulaulu|alkuvirsi|kulkue/i, text: "Seurakunta nousee seisomaan. Avustajat ja pappi saapuvat kulkueessa alttarille." },
  { match: /alkusiunaus/i, text: "Pappi seisoo alttarilla ja tekee ristinmerkin." },
  { match: /kyrie|herra armahda/i, text: "Pappi on alttarilla, seurakunta seisoo." },
  { match: /kunnia|gloria/i, text: "Seurakunta seisoo ja laulaa yhdessä." },
  { match: /p[äa]iv[äa]n rukous|kollehta/i, text: "Pappi seisoo alttarilla kädet ojennettuina rukoukseen." },
  { match: /lukukappale|ensimm[äa]inen lukukappale|toinen lukukappale/i, text: "Lukija nousee lukupulpettiin." },
  { match: /evankeliumi/i, text: "Seurakunta nousee seisomaan. Evankeliumi luetaan lukupulpetista." },
  { match: /uskontunnustus/i, text: "Seurakunta seisoo ja lausuu uskontunnustuksen yhdessä." },
  { match: /saarna/i, text: "{preacher} nousee saarnatuoliin." },
  { match: /virsi/i, text: "Seurakunta laulaa virttä. Sanat näkyvät seinän näytöillä." },
  { match: /esirukous/i, text: "Rukoilija seisoo alttarin edessä. Seurakunta rukoilee hiljaa." },
  { match: /kolehti/i, text: "Kolehti kerätään. Seurakunta istuu." },
  { match: /ehtoollinen|ehtoolliselle/i, text: "Ehtoollisen vietto. Seurakunta tulee vuoroin alttarin ääreen polvistumaan." },
  { match: /isä meidän/i, text: "Seurakunta seisoo ja rukoilee Isä meidän -rukouksen yhdessä." },
  { match: /siunaus|ylistys/i, text: "Seurakunta seisoo. Pappi kohottaa kätensä siunaukseen." },
  { match: /loppusoitto|postludi|loppulaulu/i, text: "Seurakunta poistuu kirkosta urkumusiikin soidessa." },
];

function fill(text: string, vars: Record<string, string> | undefined): string {
  return text.replace(/\{(\w+)\}/g, (_m, key: string) => vars?.[key]?.trim() || "Pappi");
}

export function templateFor(item: string, variables?: Record<string, string>): string | null {
  const rule = AD_TEMPLATES.find((r) => r.match.test(item));
  return rule ? fill(rule.text, variables) : null;
}

/** Cues for events that match a template; unknown items are skipped and returned in `skipped`. */
export function cuesFromRundown(
  events: RundownEvent[],
  speech: SpeechSpan[],
  durationSeconds: number,
): { cues: AdCue[]; skipped: string[] } {
  const skipped: string[] = [];
  const raw: { startSeconds: number; text: string }[] = [];
  for (const e of [...events].sort((a, b) => a.atSeconds - b.atSeconds)) {
    const text = templateFor(e.item, e.variables);
    if (text) raw.push({ startSeconds: e.atSeconds, text });
    else skipped.push(e.item);
  }
  const placed = placeInGaps(raw.map((r) => ({ ...r, source: "template" as const, status: "draft" as const })), speech, durationSeconds);
  // Cues pushed past the next cue's start by speech are dropped when they no longer have room.
  const cues: AdCue[] = [];
  for (const c of placed) {
    if (c.maxEndSeconds <= c.startSeconds) continue;
    const prev = cues[cues.length - 1];
    if (prev && c.startSeconds < prev.maxEndSeconds) prev.maxEndSeconds = Math.max(prev.startSeconds + 0.5, Math.min(prev.maxEndSeconds, c.startSeconds));
    if (prev && c.startSeconds < prev.maxEndSeconds) continue;
    cues.push(c);
  }
  return { cues, skipped };
}
