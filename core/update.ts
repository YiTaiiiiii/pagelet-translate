import { LATEST_RELEASE_API, RELEASES_URL, compareVersions, normalizeVersion, type UpdateState } from '../shared/update';

interface GitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
}

interface GitHubRelease {
  tag_name?: unknown;
  html_url?: unknown;
  body?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

function safeGitHubUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com' ? parsed.href : null;
  } catch {
    return null;
  }
}

export async function checkForUpdate(
  currentVersion: string,
  dismissedVersion: string | null = null,
  signal?: AbortSignal,
  apiUrl = LATEST_RELEASE_API,
): Promise<UpdateState> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json' },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
    });
    if (response.status === 404) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: RELEASES_URL,
        downloadUrl: null,
        notes: '',
        publishedAt: null,
        checkedAt: new Date().toISOString(),
        dismissedVersion,
      };
    }
    if (response.status === 403) throw new Error('GitHub 接口请求受限，请稍后再试。');
    if (!response.ok) throw new Error(`检查更新失败（${response.status}）。`);
    const data = await response.json() as GitHubRelease;
    if (data.draft || data.prerelease || typeof data.tag_name !== 'string' || !data.tag_name.trim()) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: RELEASES_URL,
        downloadUrl: null,
        notes: '',
        publishedAt: null,
        checkedAt: new Date().toISOString(),
        dismissedVersion,
      };
    }
    const latestVersion = normalizeVersion(data.tag_name);
    const assets = Array.isArray(data.assets) ? data.assets as GitHubAsset[] : [];
    const zipAsset = assets.find(a => typeof a.name === 'string' && a.name.endsWith('-chrome.zip'))
      ?? assets.find(a => typeof a.name === 'string' && a.name.endsWith('.zip'));
    const rawNotes = typeof data.body === 'string' ? data.body.trim() : '';
    const notes = rawNotes.length > 420 ? `${rawNotes.slice(0, 419)}…` : rawNotes;
    return {
      currentVersion,
      latestVersion,
      hasUpdate: compareVersions(latestVersion, currentVersion) > 0,
      releaseUrl: safeGitHubUrl(data.html_url) ?? RELEASES_URL,
      downloadUrl: safeGitHubUrl(zipAsset?.browser_download_url),
      notes,
      publishedAt: typeof data.published_at === 'string' ? data.published_at : null,
      checkedAt: new Date().toISOString(),
      dismissedVersion,
    };
  } catch (error) {
    if (controller.signal.aborted) throw new Error('检查更新超时，请检查网络后重试。');
    if (error instanceof Error) throw error;
    throw new Error('无法连接 GitHub 检查更新。');
  } finally {
    clearTimeout(timeout);
  }
}
