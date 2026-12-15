import { describe, expect, it } from "vitest";
import snapshot from "../../data/snapshot.json";
import type { ConfDoc } from "../../types";
import { isKnownTz, toUtcMs, tzOffsetHours } from "../time";

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

describe("toUtcMs", () => {
  it("VLDB 2027 January round: 5pm Pacific in winter is PST (UTC-8)", () => {
    // https://www.vldb.org/2027/submission-guidelines.html: "5:00 PM Pacific Time (Daylight Savings observed ...)"
    expect(iso(toUtcMs("2027-01-01 17:00:00", "PT"))).toBe("2027-01-02T01:00:00.000Z"); // 09:00 Beijing
    expect(iso(toUtcMs("2026-12-25 17:00:00", "PT"))).toBe("2026-12-26T01:00:00.000Z");
  });

  it("Pacific Time in summer is PDT (UTC-7)", () => {
    expect(iso(toUtcMs("2026-06-01 17:00:00", "PT"))).toBe("2026-06-02T00:00:00.000Z");
  });

  it("handles the US DST switch days (2027-03-14 / 2027-11-07)", () => {
    expect(iso(toUtcMs("2027-03-13 17:00:00", "PT"))).toBe("2027-03-14T01:00:00.000Z");
    expect(iso(toUtcMs("2027-03-14 17:00:00", "PT"))).toBe("2027-03-15T00:00:00.000Z");
    expect(iso(toUtcMs("2027-11-07 17:00:00", "PT"))).toBe("2027-11-08T01:00:00.000Z");
  });

  it("other seasonal US zones", () => {
    expect(iso(toUtcMs("2027-01-15 23:59:00", "ET"))).toBe("2027-01-16T04:59:00.000Z");
    expect(iso(toUtcMs("2027-07-15 23:59:00", "ET"))).toBe("2027-07-16T03:59:00.000Z");
  });

  it("fixed offsets and AoE", () => {
    expect(iso(toUtcMs("2027-01-01 23:59:59", "AoE"))).toBe("2027-01-02T11:59:59.000Z");
    expect(iso(toUtcMs("2027-01-01 23:59:59", "UTC-12"))).toBe("2027-01-02T11:59:59.000Z");
    expect(iso(toUtcMs("2027-01-01 23:59:59", undefined))).toBe("2027-01-02T11:59:59.000Z");
    expect(iso(toUtcMs("2027-01-01 12:00:00", "UTC+8"))).toBe("2027-01-01T04:00:00.000Z");
    expect(iso(toUtcMs("2027-01-01 12:00:00", "UTC"))).toBe("2027-01-01T12:00:00.000Z");
    expect(iso(toUtcMs("2027-07-01 12:00:00", "UTC-7"))).toBe("2027-07-01T19:00:00.000Z");
    expect(iso(toUtcMs("2027-01-01 12:00:00", "UTC+5:30"))).toBe("2027-01-01T06:30:00.000Z");
    expect(iso(toUtcMs("2027-01-01 12:00:00", "UTC+5.5"))).toBe("2027-01-01T06:30:00.000Z");
  });

  it("date without time means 23:59:59", () => {
    expect(iso(toUtcMs("2027-01-01", "UTC"))).toBe("2027-01-01T23:59:59.000Z");
  });

  it("rejects bad dates", () => {
    expect(toUtcMs("TBD", "AoE")).toBeNull();
    expect(toUtcMs("2027-13-01", "AoE")).toBeNull();
  });
});

describe("tzOffsetHours", () => {
  it("PT depends on the date", () => {
    expect(tzOffsetHours("PT", Date.UTC(2027, 0, 1))).toBe(-8);
    expect(tzOffsetHours("PT", Date.UTC(2027, 6, 1))).toBe(-7);
  });
});

describe("bundled data", () => {
  it("every timezone in the snapshot is recognized (none silently falls back to AoE)", () => {
    const unknown = (snapshot as ConfDoc[])
      .flatMap((d) => d.confs ?? [])
      .map((c) => c.timezone)
      .filter((tz) => !isKnownTz(tz));
    expect(unknown).toEqual([]);
  });
});
