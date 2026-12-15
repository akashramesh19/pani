import assert from "node:assert/strict";
import test from "node:test";
import { inMorningWindow, melbourneParts, msUntilMorningWindow, nextMelbourneMorning } from "../lib/morning-clock.mjs";

test("next morning is 07:15 Melbourne, including daylight saving", () => {
  const winterBefore = new Date("2026-06-14T21:14:00.000Z");
  assert.equal(nextMelbourneMorning(winterBefore).toISOString(), "2026-06-14T21:15:00.000Z");

  const winterAfter = new Date("2026-06-14T21:16:00.000Z");
  assert.equal(nextMelbourneMorning(winterAfter).toISOString(), "2026-06-15T21:15:00.000Z");

  const summerBefore = new Date("2026-12-14T20:00:00.000Z");
  assert.equal(nextMelbourneMorning(summerBefore).toISOString(), "2026-12-14T20:15:00.000Z");

  const inWindow = new Date("2026-12-14T20:15:30.000Z");
  assert.equal(inMorningWindow(inWindow), true);
  assert.equal(msUntilMorningWindow(inWindow), 0);
  const parts = melbourneParts(inWindow);
  assert.equal(parts.hour, 7);
  assert.equal(parts.minute, 15);
});
