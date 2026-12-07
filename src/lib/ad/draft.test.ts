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
