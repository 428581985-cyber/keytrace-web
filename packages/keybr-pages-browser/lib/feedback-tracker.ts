export const TRACKED_ISSUES_STORAGE_KEY = "keybr.myFeedbackIssues.v1";
export const FEEDBACK_STATUS_ENDPOINT =
  "https://keytrace.me/api/feedback-status";
export const ISSUES_REPO = "428581985-cyber/keytrace-web";
export const ISSUES_REPO_URL = `https://github.com/${ISSUES_REPO}`;
export const ISSUES_BASE_URL = `${ISSUES_REPO_URL}/issues/`;

const MAX_TRACKED_ISSUES = 20;
const AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export type TrackedIssueState = "open" | "closed";
export type TrackedIssueStage =
  "submitted" | "todo" | "in_progress" | "completed" | "closed";

const VALID_STAGES: ReadonlySet<string> = new Set([
  "submitted",
  "todo",
  "in_progress",
  "completed",
  "closed",
]);

export type TrackedFeedbackIssue = {
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly createdAt: string;
  readonly state: TrackedIssueState;
  readonly stateReason: string | null;
  readonly projectStatus: string | null;
  readonly stage: TrackedIssueStage;
  readonly updatedAt: string | null;
  readonly closedAt: string | null;
  readonly lastCheckedAt: number | null;
  readonly notifiedClosed: boolean;
  readonly lastNotifiedStage: TrackedIssueStage | null;
  readonly suppressInitialNotify?: boolean;
  readonly isDemo?: boolean;
};

export type RemoteIssueStatus = {
  readonly number: number;
  readonly title: string;
  readonly state: TrackedIssueState;
  readonly stateReason: string | null;
  readonly projectStatus: string | null;
  readonly stage: TrackedIssueStage;
  readonly url: string;
  readonly updatedAt: string | null;
  readonly closedAt: string | null;
};

type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function deriveIssueStage({
  state,
  stateReason,
  projectStatus,
  labels = [],
}: {
  readonly state: TrackedIssueState;
  readonly stateReason: string | null;
  readonly projectStatus?: string | null;
  readonly labels?: readonly string[];
}): TrackedIssueStage {
  if (state === "closed") {
    const reason = (stateReason ?? "").toLowerCase();
    if (reason === "not_planned" || reason === "duplicate") {
      return "closed";
    }
    return "completed";
  }

  const pStatus = (projectStatus ?? "").trim().toLowerCase();
  if (pStatus) {
    if (
      pStatus.includes("done") ||
      pStatus.includes("complete") ||
      pStatus.includes("resolved") ||
      pStatus.includes("shipped")
    ) {
      return "completed";
    }
    if (
      pStatus.includes("progress") ||
      pStatus.includes("review") ||
      pStatus.includes("doing") ||
      pStatus.includes("working") ||
      pStatus === "wip"
    ) {
      return "in_progress";
    }
    if (
      pStatus.includes("todo") ||
      pStatus.includes("to do") ||
      pStatus.includes("ready") ||
      pStatus.includes("backlog") ||
      pStatus.includes("planned") ||
      pStatus.includes("queued")
    ) {
      return "todo";
    }
  }

  for (const rawLabel of labels) {
    const label = rawLabel.trim().toLowerCase();
    if (
      label === "in-progress" ||
      label === "in progress" ||
      label === "status:in-progress" ||
      label === "wip"
    ) {
      return "in_progress";
    }
    if (
      label === "todo" ||
      label === "status:todo" ||
      label === "planned" ||
      label === "backlog" ||
      label === "ready"
    ) {
      return "todo";
    }
  }

  return "submitted";
}

function parseStage(raw: unknown): TrackedIssueStage | null {
  if (typeof raw === "string" && VALID_STAGES.has(raw)) {
    return raw as TrackedIssueStage;
  }
  return null;
}

export function subscribeTrackedIssues(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === TRACKED_ISSUES_STORAGE_KEY || event.key == null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function normalizeIssue(raw: unknown): TrackedFeedbackIssue | null {
  if (raw == null || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const num =
    typeof obj.number === "number" &&
    Number.isSafeInteger(obj.number) &&
    obj.number > 0
      ? obj.number
      : null;
  if (num == null) {
    return null;
  }
  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim()
      : `#${num}`;
  const url =
    typeof obj.url === "string" && obj.url.trim()
      ? obj.url.trim()
      : `${ISSUES_BASE_URL}${num}`;
  const state: TrackedIssueState = obj.state === "closed" ? "closed" : "open";
  const stateReason =
    typeof obj.stateReason === "string" ? obj.stateReason : null;
  const projectStatus =
    typeof obj.projectStatus === "string" && obj.projectStatus.trim()
      ? obj.projectStatus.trim()
      : null;
  const stage =
    parseStage(obj.stage) ??
    deriveIssueStage({ state, stateReason, projectStatus });
  const createdAt =
    typeof obj.createdAt === "string" && obj.createdAt
      ? obj.createdAt
      : new Date().toISOString();
  const notifiedClosed = Boolean(obj.notifiedClosed);
  const parsedLastNotified = parseStage(obj.lastNotifiedStage);
  const lastNotifiedStage: TrackedIssueStage | null =
    parsedLastNotified ?? (notifiedClosed ? "completed" : null);

  return {
    number: num,
    title,
    url,
    createdAt,
    state,
    stateReason,
    projectStatus,
    stage,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : null,
    closedAt: typeof obj.closedAt === "string" ? obj.closedAt : null,
    lastCheckedAt:
      typeof obj.lastCheckedAt === "number" &&
      Number.isFinite(obj.lastCheckedAt)
        ? obj.lastCheckedAt
        : null,
    notifiedClosed,
    lastNotifiedStage,
    suppressInitialNotify:
      obj.suppressInitialNotify === true ? true : undefined,
    isDemo: obj.isDemo === true ? true : undefined,
  };
}

export function loadTrackedIssues(): readonly TrackedFeedbackIssue[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(TRACKED_ISSUES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<number>();
    const list: TrackedFeedbackIssue[] = [];
    for (const item of parsed) {
      const normalized = normalizeIssue(item);
      if (normalized && !seen.has(normalized.number)) {
        seen.add(normalized.number);
        list.push(normalized);
      }
    }
    return list;
  } catch {
    return [];
  }
}

export function saveTrackedIssues(
  issues: readonly TrackedFeedbackIssue[],
): void {
  if (typeof window === "undefined") {
    return;
  }
  const trimmed = issues.slice(0, MAX_TRACKED_ISSUES);
  try {
    if (trimmed.length === 0) {
      window.localStorage.removeItem(TRACKED_ISSUES_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        TRACKED_ISSUES_STORAGE_KEY,
        JSON.stringify(trimmed),
      );
    }
  } catch {
    // Ignore storage quota or security errors.
  }
  emitChange();
}

export function deriveFeedbackTitle(body: string): string {
  const firstLine =
    body
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .find(Boolean) ?? body.trim();
  if (!firstLine) {
    return "Feedback";
  }
  return firstLine.length > 48 ? `${firstLine.slice(0, 48)}…` : firstLine;
}

export function recordSubmittedIssue({
  number,
  title,
  url,
}: {
  readonly number: number;
  readonly title: string;
  readonly url?: string | null;
}): TrackedFeedbackIssue {
  const existing = loadTrackedIssues();
  const resolvedUrl =
    typeof url === "string" && url.trim()
      ? url.trim()
      : `${ISSUES_BASE_URL}${number}`;
  const entry: TrackedFeedbackIssue = {
    number,
    title: title.trim() || `#${number}`,
    url: resolvedUrl,
    createdAt: new Date().toISOString(),
    state: "open",
    stateReason: null,
    projectStatus: null,
    stage: "submitted",
    updatedAt: null,
    closedAt: null,
    lastCheckedAt: null,
    notifiedClosed: false,
    lastNotifiedStage: "submitted",
  };
  const next = [entry, ...existing.filter((item) => item.number !== number)];
  saveTrackedIssues(next);
  return entry;
}

export function parseIssueNumberInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const urlMatch = trimmed.match(/\/issues\/(\d+)(?:[/?#].*)?$/i);
  const candidate = urlMatch ? urlMatch[1] : trimmed.replace(/^#/, "");
  if (!/^\d+$/.test(candidate)) {
    return null;
  }
  const num = Number.parseInt(candidate, 10);
  if (!Number.isSafeInteger(num) || num <= 0 || num > 1_000_000) {
    return null;
  }
  return num;
}

export function addManualTrackedIssue(rawInput: string): number | null {
  const num = parseIssueNumberInput(rawInput);
  if (num == null) {
    return null;
  }
  const existing = loadTrackedIssues();
  if (existing.some((item) => item.number === num)) {
    return num;
  }
  const entry: TrackedFeedbackIssue = {
    number: num,
    title: `#${num}`,
    url: `${ISSUES_BASE_URL}${num}`,
    createdAt: new Date().toISOString(),
    state: "open",
    stateReason: null,
    projectStatus: null,
    stage: "submitted",
    updatedAt: null,
    closedAt: null,
    lastCheckedAt: null,
    notifiedClosed: false,
    lastNotifiedStage: null,
    suppressInitialNotify: true,
  };
  saveTrackedIssues([entry, ...existing]);
  return num;
}

export function removeTrackedIssue(number: number): void {
  const existing = loadTrackedIssues();
  const next = existing.filter((item) => item.number !== number);
  if (next.length !== existing.length) {
    saveTrackedIssues(next);
  }
}

export function markIssuesNotified(numbers: readonly number[]): void {
  if (numbers.length === 0) {
    return;
  }
  const target = new Set(numbers);
  const existing = loadTrackedIssues();
  let changed = false;
  const next = existing.map((item) => {
    if (!target.has(item.number)) {
      return item;
    }
    const nextClosed = item.notifiedClosed || item.stage === "completed";
    if (
      item.lastNotifiedStage !== item.stage ||
      item.notifiedClosed !== nextClosed
    ) {
      changed = true;
      return {
        ...item,
        lastNotifiedStage: item.stage,
        notifiedClosed: nextClosed,
      };
    }
    return item;
  });
  if (changed) {
    saveTrackedIssues(next);
  }
}

export function isIssueResolved(issue: {
  readonly state: TrackedIssueState;
  readonly stateReason: string | null;
  readonly stage?: TrackedIssueStage;
}): boolean {
  if (issue.stage != null) {
    return issue.stage === "completed";
  }
  return (
    issue.state === "closed" &&
    (issue.stateReason == null || issue.stateReason === "completed")
  );
}

export function isNotifiableStage(stage: TrackedIssueStage): boolean {
  return stage === "todo" || stage === "in_progress" || stage === "completed";
}

export function getUnnotifiedStageIssues(
  issues: readonly TrackedFeedbackIssue[],
): readonly TrackedFeedbackIssue[] {
  return issues.filter((item) => {
    if (!isNotifiableStage(item.stage)) {
      return false;
    }
    if (item.stage === "completed" && item.notifiedClosed) {
      return false;
    }
    return item.lastNotifiedStage !== item.stage;
  });
}

export function getUnnotifiedResolvedIssues(
  issues: readonly TrackedFeedbackIssue[],
): readonly TrackedFeedbackIssue[] {
  return issues.filter(
    (item) =>
      isIssueResolved(item) &&
      !item.notifiedClosed &&
      item.lastNotifiedStage !== "completed",
  );
}

export function shouldAutoSyncTrackedIssues(
  issues: readonly TrackedFeedbackIssue[],
  now = Date.now(),
): boolean {
  const realIssues = issues.filter((item) => !item.isDemo);
  if (realIssues.length === 0) {
    return false;
  }
  return realIssues.some(
    (item) =>
      item.lastCheckedAt == null ||
      (item.state === "open" &&
        now - item.lastCheckedAt >= AUTO_SYNC_INTERVAL_MS),
  );
}

async function fetchViaBackendEndpoint(numbers: readonly number[]): Promise<{
  readonly issues: readonly RemoteIssueStatus[];
  readonly notFound: readonly number[];
} | null> {
  try {
    const res = await fetch(
      `${FEEDBACK_STATUS_ENDPOINT}?ids=${numbers.join(",")}`,
      { method: "GET" },
    );
    if (!res.ok) {
      return null;
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      issues?: unknown[];
      notFound?: unknown[];
    } | null;
    if (data?.ok !== true || !Array.isArray(data.issues)) {
      return null;
    }
    const issues: RemoteIssueStatus[] = [];
    for (const item of data.issues) {
      if (item == null || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.number !== "number") continue;
      const state: TrackedIssueState =
        obj.state === "closed" ? "closed" : "open";
      const stateReason =
        typeof obj.stateReason === "string" ? obj.stateReason : null;
      const projectStatus =
        typeof obj.projectStatus === "string" && obj.projectStatus.trim()
          ? obj.projectStatus.trim()
          : null;
      const stage =
        parseStage(obj.stage) ??
        deriveIssueStage({ state, stateReason, projectStatus });
      issues.push({
        number: obj.number,
        title:
          typeof obj.title === "string" && obj.title.trim()
            ? obj.title.trim()
            : `#${obj.number}`,
        state,
        stateReason,
        projectStatus,
        stage,
        url:
          typeof obj.url === "string" && obj.url.trim()
            ? obj.url.trim()
            : `${ISSUES_BASE_URL}${obj.number}`,
        updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : null,
        closedAt: typeof obj.closedAt === "string" ? obj.closedAt : null,
      });
    }
    const notFound = Array.isArray(data.notFound)
      ? data.notFound.filter((n): n is number => typeof n === "number")
      : [];
    return { issues, notFound };
  } catch {
    return null;
  }
}

async function fetchViaPublicGitHubApi(numbers: readonly number[]): Promise<{
  readonly issues: readonly RemoteIssueStatus[];
  readonly notFound: readonly number[];
}> {
  const issues: RemoteIssueStatus[] = [];
  const notFound: number[] = [];

  await Promise.all(
    numbers.map(async (num) => {
      try {
        const res = await fetch(
          `https://api.github.com/repos/${ISSUES_REPO}/issues/${num}`,
          {
            method: "GET",
            headers: { Accept: "application/vnd.github+json" },
          },
        );
        if (res.status === 404 || res.status === 410) {
          notFound.push(num);
          return;
        }
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as {
          number?: number;
          title?: string;
          state?: string;
          state_reason?: string | null;
          html_url?: string;
          updated_at?: string | null;
          closed_at?: string | null;
          labels?: Array<{ name?: string } | string>;
          pull_request?: unknown;
        };
        if (data.pull_request != null || typeof data.number !== "number") {
          notFound.push(num);
          return;
        }
        const state: TrackedIssueState =
          data.state === "closed" ? "closed" : "open";
        const stateReason =
          typeof data.state_reason === "string" ? data.state_reason : null;
        const labels = Array.isArray(data.labels)
          ? data.labels
              .map((l) =>
                typeof l === "string"
                  ? l
                  : typeof l?.name === "string"
                    ? l.name
                    : "",
              )
              .filter(Boolean)
          : [];
        issues.push({
          number: data.number,
          title:
            typeof data.title === "string" && data.title.trim()
              ? data.title.trim()
              : `#${data.number}`,
          state,
          stateReason,
          projectStatus: null,
          stage: deriveIssueStage({ state, stateReason, labels }),
          url:
            typeof data.html_url === "string" && data.html_url
              ? data.html_url
              : `${ISSUES_BASE_URL}${data.number}`,
          updatedAt:
            typeof data.updated_at === "string" ? data.updated_at : null,
          closedAt: typeof data.closed_at === "string" ? data.closed_at : null,
        });
      } catch {
        // Ignore single issue network failures.
      }
    }),
  );

  return { issues, notFound };
}

export async function syncTrackedIssuesStatus(
  targetNumbers?: readonly number[],
): Promise<{
  readonly updated: number;
  readonly notFound: readonly number[];
  readonly failed: boolean;
}> {
  const existing = loadTrackedIssues();
  const realIssues = existing.filter((item) => !item.isDemo);
  const requested =
    targetNumbers != null
      ? targetNumbers.filter((n) => Number.isSafeInteger(n) && n > 0)
      : realIssues.map((item) => item.number);
  const uniqueIds = Array.from(new Set(requested)).slice(0, 10);
  if (uniqueIds.length === 0) {
    return { updated: 0, notFound: [], failed: false };
  }

  const backendResult = await fetchViaBackendEndpoint(uniqueIds);
  const result = backendResult ?? (await fetchViaPublicGitHubApi(uniqueIds));

  if (result.issues.length === 0 && result.notFound.length === 0) {
    return { updated: 0, notFound: [], failed: true };
  }

  const byNumber = new Map<number, RemoteIssueStatus>(
    result.issues.map((item) => [item.number, item]),
  );
  const now = Date.now();
  const latestExisting = loadTrackedIssues();
  let updated = 0;

  const next = latestExisting.map((item) => {
    if (item.isDemo) {
      return item;
    }
    const remote = byNumber.get(item.number);
    if (!remote) {
      return item;
    }
    updated += 1;
    const isReopened = remote.state === "open" && item.state === "closed";
    const suppressFirst = item.suppressInitialNotify === true;
    const nextLastNotified: TrackedIssueStage | null = suppressFirst
      ? remote.stage
      : isReopened
        ? null
        : item.lastNotifiedStage;
    const nextNotifiedClosed = suppressFirst
      ? remote.stage === "completed"
      : isReopened
        ? false
        : item.notifiedClosed;
    return {
      ...item,
      title: remote.title,
      url: remote.url,
      state: remote.state,
      stateReason: remote.stateReason,
      projectStatus: remote.projectStatus,
      stage: remote.stage,
      updatedAt: remote.updatedAt,
      closedAt: remote.closedAt,
      lastCheckedAt: now,
      notifiedClosed: nextNotifiedClosed,
      lastNotifiedStage: nextLastNotified,
      suppressInitialNotify: undefined,
    };
  });

  if (updated > 0) {
    saveTrackedIssues(next);
  }
  return { updated, notFound: result.notFound, failed: false };
}

export function isLocalPreviewHost(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export function seedDemoResolvedIssueIfRequested(): boolean {
  if (typeof window === "undefined" || !isLocalPreviewHost()) {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("demoResolvedIssue");
  const rawStage = params.get("demoIssueStage");
  if (!raw && !rawStage) {
    return false;
  }
  const stage: TrackedIssueStage = parseStage(rawStage) ?? "completed";
  const parsedNum = parseIssueNumberInput(raw ?? "") ?? 5;
  const nowIso = new Date().toISOString();
  const isClosed = stage === "completed" || stage === "closed";
  const demoEntry: TrackedFeedbackIssue = {
    number: parsedNum,
    title:
      parsedNum === 5
        ? "[Feature][代码/MD] 要是能把 Markdown 语法也加进来就好了"
        : parsedNum === 3
          ? "[IME][中文/双拼] 建议增加首道双拼"
          : `模拟反馈问题 #${parsedNum}`,
    url: `${ISSUES_BASE_URL}${parsedNum}`,
    createdAt: nowIso,
    state: isClosed ? "closed" : "open",
    stateReason:
      stage === "completed"
        ? "completed"
        : stage === "closed"
          ? "not_planned"
          : null,
    projectStatus:
      stage === "in_progress"
        ? "In progress"
        : stage === "todo"
          ? "Todo"
          : stage === "completed"
            ? "Done"
            : null,
    stage,
    updatedAt: nowIso,
    closedAt: isClosed ? nowIso : null,
    lastCheckedAt: Date.now(),
    notifiedClosed: false,
    lastNotifiedStage: null,
    isDemo: true,
  };

  const existing = loadTrackedIssues();
  const next = [
    demoEntry,
    ...existing.filter((item) => item.number !== demoEntry.number),
  ];
  saveTrackedIssues(next);
  return true;
}
