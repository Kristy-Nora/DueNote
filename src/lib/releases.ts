import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";

const repo = "Kristy-Nora/DueNote";
const api = `https://api.github.com/repos/${repo}`;
export const RELEASES_URL = `https://github.com/${repo}/releases`;

export interface Release {
  tag: string;
  version: string;
  notes: string;
  url: string;
}

function parts(version: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error("Invalid release version");
  return match.slice(1).map(Number);
}

/** Only offer stable releases, and always construct the link on our own repository. */
export function newerRelease(current: string, data: unknown): Release | null {
  if (!data || typeof data !== "object") throw new Error("Missing release");
  const { tag_name: tag, body, name, draft, prerelease } = data as Record<string, unknown>;
  if (draft || prerelease) return null;
  if (typeof tag !== "string") throw new Error("Missing tag");
  const installed = parts(current);
  const latest = parts(tag);
  const diff = latest.findIndex((n, i) => n !== installed[i]);
  if (diff === -1 || latest[diff] < installed[diff]) return null;
  const version = latest.join(".");
  const notes = [body, name].find((value): value is string =>
    typeof value === "string" && !!value.trim() && value.trim().replace(/^(?:DueNote\s+)?v?/i, "") !== version
  );
  return {
    tag,
    version,
    notes: notes?.trim() ?? "",
    url: `${RELEASES_URL}/tag/${tag}`,
  };
}

// Automated releases can have only a tag and a generic name. The tagged
// commit often contains a useful summary; failure must not suppress the offer.
export async function releaseSummary(tag: string): Promise<string> {
  try {
    const url = `${api}/commits?sha=${encodeURIComponent(tag)}&per_page=1`;
    const message = JSON.parse(await invoke<string>("fetch_json", { url }))?.[0]?.commit?.message;
    if (typeof message === "string") {
      const title = message.split("\n")[0].replace(/^v?\d+\.\d+\.\d+[:\s-]*/, "").trim();
      if (title) return `版本提交摘要\n${title}`;
    }
  } catch {
    // The release page is still available, even if the API rate limit was reached.
  }
  return "该版本未附更新说明，详情请查看发布页。";
}

export async function checkRelease() {
  const current = await getVersion();
  const raw = await invoke<string>("fetch_json", { url: `${api}/releases/latest` });
  return { current, release: newerRelease(current, JSON.parse(raw)) };
}

/** 0–99 is download progress, 100 means the package was verified. */
export function installRelease(version: string, onProgress: (percent: number) => void) {
  const channel = new Channel<number>();
  channel.onmessage = onProgress;
  return invoke<void>("install_update", { version, onProgress: channel });
}
