export const GITHUB_REPO = 'YiTaiiiiii/pagelet-translate';
export const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const UPDATE_KEY = 'update.v1';
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface UpdateState {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  notes: string;
  publishedAt: string | null;
  checkedAt: string | null;
  dismissedVersion: string | null;
  error?: string;
}

export function emptyUpdateState(currentVersion: string): UpdateState {
  return {
    currentVersion,
    latestVersion: null,
    hasUpdate: false,
    releaseUrl: RELEASES_URL,
    downloadUrl: null,
    notes: '',
    publishedAt: null,
    checkedAt: null,
    dismissedVersion: null,
  };
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

// Compare semantic versions (e.g. "0.1.10" > "0.1.2", "0.2.0" > "0.2.0-beta.1").
export function compareVersions(a: string, b: string): number {
  const parse = (value: string) => {
    const clean = normalizeVersion(value);
    const [core = '', pre = ''] = clean.split('-', 2);
    const parts = core.split('.').map(part => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
    return { parts, pre };
  };
  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.parts.length, right.parts.length);
  for (let i = 0; i < len; i++) {
    const diff = (left.parts[i] ?? 0) - (right.parts[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  if (left.pre === right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  return left.pre.localeCompare(right.pre);
}

export function hydrateUpdateState(saved: unknown, currentVersion: string): UpdateState {
  const base = emptyUpdateState(currentVersion);
  if (!saved || typeof saved !== 'object') return base;
  const raw = saved as Record<string, unknown>;
  const latestVersion = typeof raw.latestVersion === 'string' && raw.latestVersion.trim() ? normalizeVersion(raw.latestVersion) : null;
  const hasUpdate = Boolean(latestVersion && compareVersions(latestVersion, currentVersion) > 0);
  const dismissedVersion = typeof raw.dismissedVersion === 'string' && raw.dismissedVersion.trim() ? normalizeVersion(raw.dismissedVersion) : null;
  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseUrl: typeof raw.releaseUrl === 'string' && raw.releaseUrl.startsWith('https://github.com/') ? raw.releaseUrl : RELEASES_URL,
    downloadUrl: typeof raw.downloadUrl === 'string' && raw.downloadUrl.startsWith('https://github.com/') ? raw.downloadUrl : null,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : null,
    checkedAt: typeof raw.checkedAt === 'string' ? raw.checkedAt : null,
    dismissedVersion,
  };
}
