import { describe, expect, it } from "vitest";
import reqs from "../../data/requirements.json";
import snapshot from "../../data/snapshot.json";
import type { ConfDoc, Requirement } from "../../types";

const all = reqs as Record<string, Requirement>;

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

  it("covers every CCF-A and CCF-B conference in the bundled data", () => {
    const missing = (snapshot as ConfDoc[])
      .filter((d) => ["A", "B"].includes(String(d.rank?.ccf).toUpperCase()))
      .map((d) => d.title)
      .filter((t) => !all[t]);
    expect(missing).toEqual([]);
  });
});
