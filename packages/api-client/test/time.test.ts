import { test } from "node:test";
import assert from "node:assert/strict";
import { campusDate, formatDate, formatDay, formatTime } from "../src/time.ts";

test("formats instants in campus time (IST), not device time", () => {
  assert.equal(formatTime("2026-12-21T03:05:00Z"), "8:35 AM");
  assert.equal(campusDate(new Date("2026-12-21T19:00:00Z")), "2026-12-22"); // 00:30 IST next day
});

test("invalid or missing input formats to an empty string instead of throwing", () => {
  for (const v of [undefined, null, "", "undefinedT12:00:00+05:30", "not a date"]) {
    assert.equal(formatTime(v), "");
    assert.equal(formatDate(v), "");
    assert.equal(formatDay(v), "");
  }
});
