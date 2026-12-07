import type { MilestoneKind, TargetStatus } from "../types";

/** What the desktop note needs about each favourite (written by the main window, read by the note). */
export interface WidgetItem {
  key: string;
  title: string;
  status: TargetStatus;
  /** Dates the note counts down to, in order; the kind gives the small 摘 / 全 / 辩 / 果 mark. */
  deadlines: [number, MilestoneKind][];
  tbd: boolean;
}

export const STATUS_LABEL: Record<TargetStatus, string> = {
  preparing: "准备中",
  submitted: "已提交",
  rebuttal: "Rebuttal",
  accepted: "已录用",
  rejected: "未录用",
  dropped: "已放弃",
};

export const KIND_MARK: Record<MilestoneKind, string> = { abstract: "摘", full: "全", rebuttal: "辩", decision: "果" };
