# Audio description (AD) for services

Status: building blocks only (`src/lib/ad/`). No database model, UI or worker job yet.
Plan: the project's `ad/audio-description-plan-2026-12-06.md`.

## Path
1. **Cues** (`cues.ts`): timed Finnish text, each with a latest end (`maxEndSeconds` = start of the next speech). `speechGaps()` and `placeInGaps()` work from transcript segments (the auditor's final transcript). Export/import as JSON (`version: 1`) and as a WebVTT copy.
2. **TTS** (`tts.ts`): offline [Piper](https://github.com/rhasspy/piper), same engine as piprogram. Not bundled. Set `AD_TTS_MODEL_DIR` (directory with `<voice>.onnx` + `.onnx.json`), optional `AD_TTS_VOICE` (default `fi_FI-harri-medium`), `AD_TTS_PIPER`, `AD_TTS_TIMEOUT_MS`. Check the voice licence. Without `AD_TTS_MODEL_DIR` `piperConfigFromEnv()` returns null. Voice files are never committed.
3. **Fit** (`fit.ts`): each cue is synthesized, measured, and sped up by at most 1.15x (`atempo`) to fit its window. A cue that still does not fit is flagged `overflow`; the operator must shorten the text. No overlap with speech is ever produced silently. Text budget estimate: 14 characters per second (`budgetChars`).
4. **Render** (`render.ts`): one 48 kHz stereo WAV of exactly the programme's sample count (`samplesForDuration(probeDuration(vod))`), cues placed with `adelay`, programme ducked under the voice with `sidechaincompress` (about -12 dB, `duckDb`), limiter, then verified with ffprobe (`renderAd` throws on a length mismatch). The VOD's own file must be used for the length: YouTube's reported duration is rounded to seconds.

## Upload (manual, no API)
YouTube Studio > Subtitles/Languages > Finnish > Descriptive audio > Add (needs the multi-language audio feature; the language must already have an audio track). File: audio only, about the video's length. See https://support.google.com/youtube/answer/16166822.

## Rules
CPU only, no GPU window issues. No test audio to the church speakers. No real recordings or transcripts in tests (tests use generated tones and a fake synthesizer).

5. **Templates** (`templates.ts`): `cuesFromRundown(events, speech, duration)` turns pirundown item ids/titles plus the times they were fired into draft cues (Lutheran service order, Finnish). Unknown items are returned as `skipped`.
6. **Bundle** (`bundle.ts`): `makeOperatorBundle` writes ad.m4a, ad.wav, cues.vtt, cues.json and UPLOAD.md for the operator.

The speech gaps need no separate auditor export: saarnavideo already holds the transcript segments, so `speechGaps()` runs on those.

## App (this repo)
- `AdTrack` model (one per project; `cues` JSON). Apply with `npm run db:push` (the migrations folder is historical).
- `GET/PUT /api/projects/{id}/ad` read and save cues (validated). `POST /api/projects/{id}/ad/draft {events, sourceId?, save?}` drafts template cues from pirundown fire events and the active transcript (speech gaps). `GET .../ad/export?format=vtt|json`.
- Editor page: `/projects/{id}/ad` (`AdEditor`): per-cue start, latest end, text with the character budget, draft/approved, draft from events, VTT/JSON download.

- Fire log: `POST .../ad/draft {history, recordingStart, offsetSeconds?, variables?}` takes pirundown's `rundown.history` (GET /api/v1/rundown; newest first, at most 100 entries, so fetch it soon after the service) and the ISO wall-clock time of second 0 of the recording.
- Producing the audio: `npm run ad:render -- --project <id> --out <dir> [--drafts] [--duck-db -12]` (`scripts/ad-render.ts`, `src/lib/ad/produce.ts`). Uses approved cues (or all with `--drafts`), Piper from `AD_TTS_MODEL_DIR`, the project's first source as programme, and writes the operator bundle. Fails before rendering when a cue overflows its window.

## Not built yet
A UI button/worker job for rendering (a CLI for now; a MediaJob type would touch the worker and fffleet routing, on hold).
