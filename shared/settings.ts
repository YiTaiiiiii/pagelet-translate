import { DEFAULT_LANGUAGES, parseLanguages, type LanguagePair } from './languages';

export const MAX_CONCURRENT_REQUESTS = 10;
export const STORAGE_KEY = 'settings.v1';
export type DisplayMode = 'bilingual' | 'translated';
// Sites (scheme + host) that start translating on their own. Kept apart from
// Settings so saving the options page never overwrites this list.
export const AUTO_SITES_KEY = 'auto-sites.v1';
export interface AutoSite { site: string | null; enabled: boolean }
export function siteOf(url: string | undefined): string | null {
  try { const u = new URL(url || ''); return /^https?:$/.test(u.protocol) ? `${u.protocol}//${u.hostname}` : null; }
  catch { return null; }
}
export function sitePattern(site: string) { return `${site}/*`; }
// Bilingual translations repeat links and emphasis of the original (on by
// default). Kept apart from Settings: switching it neither clears results nor
// stops translating pages.
export const RICH_TEXT_KEY = 'rich-text.v1';

// Request format of the configured service. Both are spoken by many
// providers beyond their originators (DeepSeek, Kimi, GLM, gateways).
export type ApiFormat = 'openai' | 'anthropic';
// How much the model may think before answering. 'default' sends nothing and
// leaves the provider default; 'off' asks known providers to skip thinking.
export type Thinking = 'default' | 'off' | 'low' | 'medium' | 'high';
export const THINKING_LEVELS: Thinking[] = ['default', 'off', 'low', 'medium', 'high'];

export interface ServiceProfile {
  id: string;
  name: string;
  provider: string;
  format: ApiFormat;
  endpoint: string;
  apiKey: string;
  model: string;
  thinking: Thinking;
  testedAt: string | null;
}

export interface Settings extends LanguagePair {
  // Active service fields kept at the top level for compatibility and quick access.
  provider: string;
  format: ApiFormat;
  endpoint: string;
  apiKey: string;
  model: string;
  thinking: Thinking;
  mode: DisplayMode;
  testedAt: string | null;
  // Page corner progress indicator visibility.
  showProgress: boolean;
  // Periodic GitHub Releases update check.
  autoCheckUpdate: boolean;
  // Multi-profile configuration list; activeProfileId points into profiles.
  activeProfileId: string;
  profiles: ServiceProfile[];
}

export const DEFAULT_PROFILE_ID = 'default';

export const DEFAULT_PROFILE: ServiceProfile = {
  id: DEFAULT_PROFILE_ID,
  name: 'DeepSeek',
  provider: 'deepseek',
  format: 'openai',
  endpoint: 'https://api.deepseek.com',
  apiKey: '',
  model: 'deepseek-flash',
  thinking: 'off',
  testedAt: null,
};

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_LANGUAGES,
  provider: DEFAULT_PROFILE.provider,
  format: DEFAULT_PROFILE.format,
  endpoint: DEFAULT_PROFILE.endpoint,
  apiKey: DEFAULT_PROFILE.apiKey,
  model: DEFAULT_PROFILE.model,
  thinking: DEFAULT_PROFILE.thinking,
  mode: 'bilingual',
  testedAt: null,
  showProgress: true,
  autoCheckUpdate: true,
  activeProfileId: DEFAULT_PROFILE.id,
  profiles: [{ ...DEFAULT_PROFILE }],
};

// Local loopback and RFC1918 / mDNS private addresses may use plain HTTP
// (e.g. Ollama or vLLM on a LAN server); public hosts must use HTTPS.
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

// Local or LAN HTTP services (e.g. Ollama, local vLLM) often do not require an API key.
export function allowsEmptyKey(endpoint: string): boolean {
  try {
    const u = new URL(endpoint.trim());
    return u.protocol === 'http:' && isPrivateHost(u.hostname);
  } catch {
    return false;
  }
}

export function isProfileReady(profile: Pick<ServiceProfile, 'endpoint' | 'apiKey' | 'model'>): boolean {
  return Boolean(profile.endpoint.trim() && profile.model.trim() && (profile.apiKey.trim() || allowsEmptyKey(profile.endpoint)));
}

// Strip a pasted full request path so users can paste directly from provider docs.
export function cleanEndpointInput(value: string, format: ApiFormat): { endpoint: string; cleaned: boolean; suggestedFormat?: ApiFormat } {
  const trimmed = value.trim();
  let url: URL;
  try { url = new URL(trimmed); } catch { return { endpoint: trimmed, cleaned: false }; }
  const path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith('/chat/completions')) {
    const base = path.slice(0, -'/chat/completions'.length);
    return {
      endpoint: `${url.origin}${base}`,
      cleaned: true,
      ...(format !== 'openai' ? { suggestedFormat: 'openai' } : {}),
    };
  }
  if (path.endsWith('/v1/messages')) {
    const base = path.slice(0, -'/v1/messages'.length);
    return {
      endpoint: `${url.origin}${base}`,
      cleaned: true,
      ...(format !== 'anthropic' ? { suggestedFormat: 'anthropic' } : {}),
    };
  }
  if (path.endsWith('/messages')) {
    const base = path.slice(0, -'/messages'.length);
    return {
      endpoint: `${url.origin}${base}`,
      cleaned: true,
      ...(format !== 'anthropic' ? { suggestedFormat: 'anthropic' } : {}),
    };
  }
  return { endpoint: `${url.origin}${path}`, cleaned: false };
}

export function previewRequestUrl(endpoint: string, format: ApiFormat): string {
  try {
    const base = normalizeEndpoint(endpoint, format);
    if (format === 'anthropic') return `${base}${/\/v1$/.test(base) ? '' : '/v1'}/messages`;
    return `${base}/chat/completions`;
  } catch {
    return '';
  }
}

export function normalizeEndpoint(value: string, format: ApiFormat = 'openai'): string {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error('请填写完整的服务地址，例如 https://api.deepseek.com'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isPrivateHost(url.hostname))) {
    throw new Error('服务地址需要使用 HTTPS（仅本机或局域网允许 HTTP）。');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('服务地址不能包含账号、密码、查询参数或锚点。');
  }
  const path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith('/chat/completions')) {
    if (format !== 'openai') throw new Error('这是 OpenAI 格式的完整地址，请填写服务根地址并确认接口格式。');
    return `${url.origin}${path.slice(0, -'/chat/completions'.length)}`;
  }
  if (path.endsWith('/messages')) {
    if (format !== 'anthropic') throw new Error('这是 Anthropic 格式的完整地址，请填写服务根地址并确认接口格式。');
    const stripped = path.endsWith('/v1/messages') ? path.slice(0, -'/v1/messages'.length) : path.slice(0, -'/messages'.length);
    return `${url.origin}${stripped}`;
  }
  return `${url.origin}${path}`;
}

export function parseProfile(value: unknown, requireKey = true): ServiceProfile {
  if (!value || typeof value !== 'object') throw new Error('配置格式不正确，请重新填写。');
  const input = value as Record<string, unknown>;
  if (typeof input.endpoint !== 'string' || typeof input.apiKey !== 'string') {
    throw new Error('请填写服务地址和 API Key。');
  }
  const format = input.format === undefined ? 'openai' : input.format;
  if (format !== 'openai' && format !== 'anthropic') throw new Error('请选择接口格式。');
  const endpoint = normalizeEndpoint(input.endpoint, format);
  const apiKey = input.apiKey.trim();
  if (requireKey && !apiKey && !allowsEmptyKey(endpoint)) throw new Error('请先填写 API Key。');
  if (apiKey && (/\s/.test(apiKey) || apiKey.length > 4096)) throw new Error('API Key 格式不正确，请检查是否多复制了内容。');
  const model = (input.model === undefined ? DEFAULT_PROFILE.model : typeof input.model === 'string' ? input.model : '').trim();
  if (!model) throw new Error('请填写模型 ID。');
  if (/\s/.test(model) || model.length > 200) throw new Error('模型 ID 格式不正确。');
  const thinking = input.thinking === undefined ? 'off' : input.thinking;
  if (!THINKING_LEVELS.includes(thinking as Thinking)) throw new Error('请选择思考强度。');
  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim().slice(0, 64) : DEFAULT_PROFILE_ID;
  const fallbackName = (() => { try { return new URL(endpoint).hostname; } catch { return '默认配置'; } })();
  const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 40) : fallbackName;
  return {
    id,
    name,
    provider: typeof input.provider === 'string' && input.provider ? input.provider : 'custom',
    format,
    endpoint,
    apiKey,
    model,
    thinking: thinking as Thinking,
    testedAt: typeof input.testedAt === 'string' ? input.testedAt : null,
  };
}

export function applyActiveProfile(settings: Settings, profileId?: string): Settings {
  const list = settings.profiles.length ? settings.profiles : [{ ...DEFAULT_PROFILE }];
  const active = list.find(item => item.id === (profileId ?? settings.activeProfileId)) ?? list[0]!;
  return {
    ...settings,
    provider: active.provider,
    format: active.format,
    endpoint: active.endpoint,
    apiKey: active.apiKey,
    model: active.model,
    thinking: active.thinking,
    testedAt: active.testedAt,
    activeProfileId: active.id,
    profiles: list,
  };
}

// Read persisted settings leniently, migrating legacy single-service records
// into a one-item profile list without losing keys or preferences.
export function hydrateSettings(saved: unknown): Settings {
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_SETTINGS, profiles: [{ ...DEFAULT_PROFILE }] };
  const raw = saved as Record<string, unknown>;
  const languages = (() => { try { return parseLanguages(raw); } catch { return DEFAULT_LANGUAGES; } })();
  const mode: DisplayMode = raw.mode === 'translated' ? 'translated' : 'bilingual';
  const showProgress = typeof raw.showProgress === 'boolean' ? raw.showProgress : true;
  const autoCheckUpdate = typeof raw.autoCheckUpdate === 'boolean' ? raw.autoCheckUpdate : true;
  let profiles: ServiceProfile[] = [];
  if (Array.isArray(raw.profiles) && raw.profiles.length) {
    const seen = new Set<string>();
    for (const item of raw.profiles) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const id = typeof p.id === 'string' && p.id.trim() && !seen.has(p.id.trim()) ? p.id.trim() : `p-${profiles.length + 1}`;
      seen.add(id);
      const format: ApiFormat = p.format === 'anthropic' ? 'anthropic' : 'openai';
      const thinking: Thinking = THINKING_LEVELS.includes(p.thinking as Thinking) ? p.thinking as Thinking : 'default';
      const endpoint = typeof p.endpoint === 'string' ? p.endpoint : DEFAULT_PROFILE.endpoint;
      const fallbackName = (() => { try { return new URL(endpoint).hostname; } catch { return '服务配置'; } })();
      profiles.push({
        id,
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : fallbackName,
        provider: typeof p.provider === 'string' && p.provider ? p.provider : 'custom',
        format,
        endpoint,
        apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
        model: typeof p.model === 'string' ? p.model : DEFAULT_PROFILE.model,
        thinking,
        testedAt: typeof p.testedAt === 'string' ? p.testedAt : null,
      });
    }
  }
  if (!profiles.length) {
    const format: ApiFormat = raw.format === 'anthropic' ? 'anthropic' : 'openai';
    const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint : DEFAULT_PROFILE.endpoint;
    const provider = typeof raw.provider === 'string' && raw.provider ? raw.provider : DEFAULT_PROFILE.provider;
    const thinking: Thinking = THINKING_LEVELS.includes(raw.thinking as Thinking) ? raw.thinking as Thinking : DEFAULT_PROFILE.thinking;
    const model = typeof raw.model === 'string' ? raw.model : DEFAULT_PROFILE.model;
    const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey : '';
    const testedAt = typeof raw.testedAt === 'string' ? raw.testedAt : null;
    const fallbackName = (() => { try { return new URL(endpoint).hostname; } catch { return '默认配置'; } })();
    profiles = [{ id: DEFAULT_PROFILE_ID, name: provider === 'deepseek' ? 'DeepSeek' : fallbackName, provider, format, endpoint, apiKey, model, thinking, testedAt }];
  }
  const activeProfileId = typeof raw.activeProfileId === 'string' && profiles.some(p => p.id === raw.activeProfileId)
    ? raw.activeProfileId
    : profiles[0]!.id;
  return applyActiveProfile({
    ...DEFAULT_SETTINGS,
    ...languages,
    mode,
    showProgress,
    autoCheckUpdate,
    activeProfileId,
    profiles,
  }, activeProfileId);
}

export function parseSettings(value: unknown): Settings {
  if (!value || typeof value !== 'object') throw new Error('配置格式不正确，请重新填写。');
  const input = value as Record<string, unknown>;
  if (input.mode !== 'bilingual' && input.mode !== 'translated') throw new Error('请选择译文显示方式。');
  const showProgress = typeof input.showProgress === 'boolean' ? input.showProgress : true;
  const autoCheckUpdate = typeof input.autoCheckUpdate === 'boolean' ? input.autoCheckUpdate : true;
  const languages = parseLanguages(input);
  if (Array.isArray(input.profiles) && input.profiles.length) {
    const activeId = typeof input.activeProfileId === 'string' && input.activeProfileId ? input.activeProfileId : '';
    const seen = new Set<string>();
    const profiles: ServiceProfile[] = [];
    for (let index = 0; index < input.profiles.length; index++) {
      const raw = input.profiles[index];
      const candidate = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
      const id = typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id.trim() : `p-${index + 1}`;
      if (seen.has(id)) throw new Error('配置编号重复，请重新保存。');
      seen.add(id);
      const isActive = id === activeId || (!activeId && index === 0);
      if (isActive) {
        profiles.push(parseProfile({ ...candidate, id }, true));
      } else {
        // Inactive incomplete drafts must not block saving or testing another profile.
        try {
          profiles.push(parseProfile({ ...candidate, id }, false));
        } catch {
          const format: ApiFormat = candidate.format === 'anthropic' ? 'anthropic' : 'openai';
          const thinking: Thinking = THINKING_LEVELS.includes(candidate.thinking as Thinking) ? candidate.thinking as Thinking : 'default';
          profiles.push({
            id,
            name: typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name.trim().slice(0, 40) : `草稿 ${index + 1}`,
            provider: typeof candidate.provider === 'string' && candidate.provider ? candidate.provider : 'custom',
            format,
            endpoint: typeof candidate.endpoint === 'string' ? candidate.endpoint.trim() : '',
            apiKey: typeof candidate.apiKey === 'string' ? candidate.apiKey.trim() : '',
            model: typeof candidate.model === 'string' ? candidate.model.trim() : '',
            thinking,
            testedAt: null,
          });
        }
      }
    }
    const resolvedActive = profiles.some(p => p.id === activeId) ? activeId : profiles[0]!.id;
    return applyActiveProfile({
      ...DEFAULT_SETTINGS,
      ...languages,
      mode: input.mode,
      showProgress,
      autoCheckUpdate,
      activeProfileId: resolvedActive,
      profiles,
    }, resolvedActive);
  }
  const active = parseProfile({
    id: typeof input.activeProfileId === 'string' && input.activeProfileId ? input.activeProfileId : DEFAULT_PROFILE_ID,
    name: typeof input.name === 'string' && input.name ? input.name : undefined,
    provider: input.provider,
    format: input.format,
    endpoint: input.endpoint,
    apiKey: input.apiKey,
    model: input.model,
    thinking: input.thinking,
    testedAt: input.testedAt,
  }, true);
  return applyActiveProfile({
    ...DEFAULT_SETTINGS,
    ...languages,
    mode: input.mode,
    showProgress,
    autoCheckUpdate,
    activeProfileId: active.id,
    profiles: [active],
  }, active.id);
}

export function permissionOrigin(endpoint: string, format: ApiFormat = 'openai'): string {
  const url = new URL(normalizeEndpoint(endpoint, format));
  return `${url.protocol}//${url.hostname}/*`;
}

export type Reply<T> = ({ ok: true; data: T } | { ok: false; error: string }) & { version?: string };
export interface ConnectionResult { testedAt: string; latencyMs?: number }

export interface UiBridge {
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  watchSettings?(listener: (settings: Settings) => void): () => void;
  savePreferences?(patch: Partial<Pick<Settings, 'sourceLanguage' | 'targetLanguage' | 'mode' | 'showProgress' | 'autoCheckUpdate'>>): Promise<void>;
  selectProfile?(profileId: string): Promise<Settings>;
  testConnection(settings: Settings): Promise<ConnectionResult>;
  fetchModels?(profile: Pick<ServiceProfile, 'format' | 'endpoint' | 'apiKey'>): Promise<string[]>;
  saveMode(mode: DisplayMode): Promise<void>;
  saveLanguages(pair: LanguagePair): Promise<import('./translation').PageState | void>;
  saveScope?(scope: import('./engine').Scope): Promise<import('./translation').PageState>;
  retryTranslation?(): Promise<import('./translation').PageState>;
  getUsage?(): Promise<import('./usage').UsageRecord[]>;
  watchUsage?(listener: (records: import('./usage').UsageRecord[]) => void): () => void;
  getShortcut(): Promise<string>;
  getPageHost(): Promise<string>;
  openSettings(): void;
  openShortcuts(): void;
  reloadExtension?(): void;
  getPageState?(): Promise<import('./translation').PageState>;
  toggleTranslation?(endpoint: string, format?: ApiFormat, currentlyEnabled?: boolean): Promise<import('./translation').PageState>;
  getAutoSite?(): Promise<AutoSite>;
  saveAutoSite?(site: string, enabled: boolean): Promise<import('./translation').PageState>;
  getAutoSites?(): Promise<string[]>;
  addAutoSite?(site: string): Promise<string[]>;
  removeAutoSite?(site: string): Promise<string[]>;
  watchPageState?(listener: (state: import('./translation').PageState) => void): () => void;
  getRichText?(): Promise<boolean>;
  saveRichText?(enabled: boolean): Promise<boolean>;
  getUpdateState?(): Promise<import('./update').UpdateState>;
  checkUpdate?(): Promise<import('./update').UpdateState>;
  dismissUpdate?(version: string): Promise<import('./update').UpdateState>;
}
