import { expect, it } from "vitest";
import { speechFromSegments } from "./draft";

it("merges close segments and sorts", () => {
  expect(
    speechFromSegments([
      { startSeconds: 10, endSeconds: 12 },
      { startSeconds: 0, endSeconds: 2 },
      { startSeconds: 2.2, endSeconds: 4 },
    ]),
  ).toEqual([
    { startSeconds: 0, endSeconds: 4 },
    { startSeconds: 10, endSeconds: 12 },
  ]);
});

import { eventsFromHistory } from "./draft";

it("turns pirundown history into events relative to the recording start", () => {
  const history = [
    { timestamp: "2026-12-06T10:05:00.000Z", type: "cue_fired", detail: { id: "saarna", title: "Saarna" } },
    { timestamp: "2026-12-06T10:00:10.000Z", type: "cue_fired", detail: { id: "alkusoitto", title: "Alkusoitto" } },
    { timestamp: "2026-12-06T10:00:20.000Z", type: "action_executed", detail: { id: "alkusoitto" } },
    { timestamp: "2026-12-06T09:59:00.000Z", type: "cue_fired", detail: { id: "ennen", title: "Ennen" } },
  ];
  expect(eventsFromHistory(history, "2026-12-06T10:00:00.000Z", 2)).toEqual([
    { item: "Alkusoitto alkusoitto", atSeconds: 12 },
    { item: "Saarna saarna", atSeconds: 302 },
  ]);
  expect(() => eventsFromHistory([], "nope")).toThrow();
});
