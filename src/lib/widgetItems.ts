import type { Conference, MilestoneKind, TargetStatus } from "../types";
import { hasTbd } from "./data";
import { rebuttalOf } from "./progress";
import type { WidgetItem } from "./widget";

/** Build the compact list the desktop note reads (written by the main window only). */
export function toWidgetItems(list: Conference[], statuses: Record<string, TargetStatus>, rebuttals: Record<string, number> = {}): WidgetItem[] {
  return list.map((c) => {
    const status = statuses[c.key] ?? "preparing";
    let deadlines: [number, MilestoneKind][] = [];
    if (status === "rebuttal") {
      const at = rebuttalOf(c, rebuttals[c.key]);
      if (at) deadlines = [[at, "rebuttal"]];
    } else if (status !== "accepted" && status !== "rejected") {
      deadlines = c.milestones
        .filter((m) => (m.kind === "abstract" || m.kind === "full" || (status === "submitted" && m.kind === "decision")) && m.at !== null)
        .map((m) => [m.at as number, m.kind] as [number, MilestoneKind])
        .sort((a, b) => a[0] - b[0]);
    }
    return { key: c.key, title: c.title, status, deadlines, tbd: status === "preparing" || status === "dropped" ? hasTbd(c) : false };
  });
}
