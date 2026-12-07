export interface TimelineItem {
  abstract_deadline?: string;
  deadline?: string;
  rebuttal_deadline?: string;
  decision_deadline?: string;
  comment?: string;
}

export interface ConfEdition {
  year: number;
  id: string;
  link?: string;
  timeline?: TimelineItem[];
  timezone?: string;
  date?: string;
  place?: string;
}

export interface ConfDoc {
  title: string;
  description?: string;
  sub: string;
  rank?: { ccf?: string; core?: string; thcpl?: string };
  dblp?: string;
  confs?: ConfEdition[];
}

export type MilestoneKind = "abstract" | "full" | "rebuttal" | "decision";

export interface Milestone {
  kind: MilestoneKind;
  raw: string;
  /** UTC epoch ms, null when TBD / unparseable */
  at: number | null;
  round?: string;
  /** index of the timeline round this milestone belongs to */
  roundIndex: number;
}

export interface Conference {
  key: string;
  title: string;
  fullName: string;
  sub: string;
  rank: string;
  edition?: ConfEdition;
  milestones: Milestone[];
  roundCount: number;
}

export interface Requirement {
  edition: string;
  format: string;
  templateUrl?: string;
  pageLimit: string;
  anonymity: string;
  system: string;
  submissionUrl?: string;
  requirements: string[];
  cfpUrl?: string;
  verifiedAt: string;
}

export type TargetStatus = "preparing" | "submitted" | "rebuttal" | "accepted" | "rejected" | "dropped";

/** Per-conference submission checklist: ticked item texts plus the user's own items. */
export interface CheckState {
  done: string[];
  custom: string[];
}
