import { describe, expect, it } from "vitest";
import reqs from "../../data/requirements.json";
import snapshot from "../../data/snapshot.json";
import type { ConfDoc, Requirement } from "../../types";
import { toConferences } from "../data";
import { editionYear, requirementsFor } from "../reqs";

const all = reqs as Record<string, Requirement>;

describe("conference edition matching", () => {
  const conf = toConferences(snapshot as ConfDoc[]).find((c) => c.title === "SIGMOD")!;
  it("pairs the Seoul edition with the 2028 CFP and 2027 first-round deadlines", () => {
    expect(conf.edition).toMatchObject({ year: 2028, place: "Seoul, Korea", timezone: "AoE" });
    expect(conf.milestones.slice(0, 2).map((m) => m.raw.slice(0, 10))).toEqual(["2027-01-10", "2027-01-17"]);
    const stale = { ...all.SIGMOD, edition: "SIGMOD 2027", cfpUrl: "https://2027.sigmod.org/" };
    expect(requirementsFor([conf], { SIGMOD: stale }).SIGMOD).toMatchObject({
      edition: "SIGMOD 2028", cfpUrl: "https://2028.sigmod.org/calls/sigmod-research/",
      submissionUrl: "https://cmt3.research.microsoft.com/SIGMOD2028",
    });
  });

  it("never substitutes a different edition's CFP when the next edition appears", () => {
    const next = { ...conf, edition: { year: 2029, id: "sigmod29" } };
    expect(requirementsFor([next], all).SIGMOD).toBeUndefined();
    const remote = { ...all.SIGMOD, edition: "SIGMOD 2029" };
    expect(requirementsFor([next], { SIGMOD: remote }).SIGMOD).toBe(remote);
  });
});

describe("requirements.json", () => {
  it("every entry has the required fields and a source link", () => {
    for (const [name, r] of Object.entries(all)) {
      expect(typeof r.edition, name).toBe("string");
      expect(typeof r.format, name).toBe("string");
      expect(typeof r.pageLimit, name).toBe("string");
      expect(r.verifiedAt, name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Array.isArray(r.requirements) && r.requirements.length > 0, name).toBe(true);
      expect(r.cfpUrl, name).toMatch(/^https?:\/\//);
    }
  });

  it("every edition label reads as a plausible year (not an edition number like CADE-31)", () => {
    for (const [name, r] of Object.entries(all)) {
      const year = editionYear(r.edition);
      if (year !== undefined) expect(year, `${name}: ${r.edition}`).toBeGreaterThanOrEqual(2015);
      if (year !== undefined) expect(year, `${name}: ${r.edition}`).toBeLessThanOrEqual(new Date().getFullYear() + 3);
    }
    expect(editionYear("AAAI-27")).toBe(2027);
    expect(editionYear("NSDI '27（'28 尚未公布）")).toBe(2027);
    expect(editionYear("SC27")).toBe(2027);
    expect(editionYear("CADE 2027（第 31 届，与 FSCD 联合）")).toBe(2027);
  });

  it("covers every CCF-A and CCF-B conference in the bundled data", () => {
    const missing = (snapshot as ConfDoc[])
      .filter((d) => ["A", "B"].includes(String(d.rank?.ccf).toUpperCase()))
      .map((d) => d.title)
      .filter((t) => !all[t]);
    expect(missing).toEqual([]);
  });
});
