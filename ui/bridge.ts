import {
  STORAGE_KEY,
  allowsEmptyKey,
  hydrateSettings,
  normalizeEndpoint,
  parseSettings,
  permissionOrigin,
  siteOf,
  sitePattern,
  type ApiFormat,
  type AutoSite,
  type ConnectionResult,
  type Reply,
  type ServiceProfile,
  type Settings,
  type UiBridge,
} from '../shared/settings';
import { type PageState } from '../shared/translation';
import { USAGE_KEY, type UsageRecord } from '../shared/usage';
import { type UpdateState } from '../shared/update';
import { BUILD_VERSION, ExtensionUpdateError } from '../shared/runtime';

async function send<T>(message: object): Promise<T> {
  const reply: Reply<T> = await chrome.runtime.sendMessage(message);
  if (reply && reply.version !== BUILD_VERSION) throw new ExtensionUpdateError();
  if (!reply?.ok) throw new Error(reply?.error || '无法连接扩展，请重新打开面板。');
  return reply.data;
}

// Call chrome.permissions.request directly from the user's click handler with
// zero preceding awaits so Chrome never drops the user gesture. Already-granted
// origins resolve to true immediately without showing a prompt.
async function requestHostPermission(origin: string): Promise<boolean> {
  if (!chrome.permissions?.request) return true;
  try {
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

export const extensionBridge: UiBridge = {
  getSettings: () => send<Settings>({ type: 'get-settings' }),
  async saveSettings(input) {
    const settings = parseSettings(input);
    return send<void>({ type: 'save-settings', settings });
  },
  watchSettings(listener) {
    if (!chrome.storage?.onChanged) return () => {};
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[STORAGE_KEY]?.newValue) {
        listener(hydrateSettings(changes[STORAGE_KEY]!.newValue));
      }
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  },
  savePreferences: patch => send<void>({ type: 'save-preferences', patch }),
  selectProfile: profileId => send<Settings>({ type: 'select-profile', profileId }),
  async testConnection(input) {
    const settings = parseSettings(input);
    const permitted = await requestHostPermission(permissionOrigin(settings.endpoint, settings.format));
    if (!permitted) throw new Error('你取消了连接授权，Key 没有发送。');
    return send<ConnectionResult>({ type: 'test-connection', settings });
  },
  async fetchModels(profile: Pick<ServiceProfile, 'format' | 'endpoint' | 'apiKey'>) {
    const endpoint = normalizeEndpoint(profile.endpoint, profile.format);
    const apiKey = profile.apiKey.trim();
    if (!apiKey && !allowsEmptyKey(endpoint)) throw new Error('请先填写 API Key，再拉取模型列表。');
    const permitted = await requestHostPermission(permissionOrigin(endpoint, profile.format));
    if (!permitted) throw new Error('需要授权访问该服务地址才能拉取模型列表。');
    return send<string[]>({ type: 'fetch-models', profile: { format: profile.format, endpoint, apiKey } });
  },
  saveScope: scope => send<PageState>({ type: 'save-scope', scope }),
  retryTranslation: () => send<PageState>({ type: 'pagelet-retry' }),
  saveMode: mode => send<void>({ type: 'save-mode', mode }),
  saveLanguages: languages => send<PageState>({ type: 'save-languages', languages }),
  getUsage: () => send<UsageRecord[]>({ type: 'get-usage' }),
  watchUsage(listener) {
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && Array.isArray(changes[USAGE_KEY]?.newValue)) listener(changes[USAGE_KEY]!.newValue);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  },
  async getShortcut() {
    const commands = await chrome.commands.getAll();
    return commands.find(command => command.name === 'toggle-translation')?.shortcut || '';
  },
  async getPageHost() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try { return new URL(tab?.url || '').hostname || '当前网页'; }
    catch { return '当前网页'; }
  },
  openSettings: () => { void chrome.runtime.openOptionsPage(); },
  openShortcuts: () => { void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); },
  reloadExtension: () => chrome.runtime.reload(),
  getPageState: () => send<PageState>({ type: 'pagelet-get-state' }),
  async toggleTranslation(endpoint, format: ApiFormat = 'openai', currentlyEnabled = false) {
    if (!currentlyEnabled) {
      const origin = permissionOrigin(endpoint, format);
      const granted = await requestHostPermission(origin);
      if (!granted) throw new Error('尚未获得访问模型服务的授权，请允许后重试。');
    }
    return send<PageState>({ type: 'pagelet-toggle' });
  },
  getAutoSite: () => send<AutoSite>({ type: 'get-auto-site' }),
  async saveAutoSite(site, enabled) {
    if (enabled && !await requestHostPermission(sitePattern(site))) throw new Error('没有获得这个网站的访问授权，未开启自动翻译。');
    return send<PageState>({ type: 'save-auto-site', enabled });
  },
  getAutoSites: () => send<string[]>({ type: 'get-auto-sites' }),
  async addAutoSite(raw) {
    const normalized = siteOf(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    if (!normalized) throw new Error('请输入有效的网站地址，例如 example.com');
    if (!await requestHostPermission(sitePattern(normalized))) throw new Error('没有获得这个网站的访问授权。');
    return send<string[]>({ type: 'add-auto-site', site: normalized });
  },
  removeAutoSite: site => send<string[]>({ type: 'remove-auto-site', site }),
  getRichText: () => send<boolean>({ type: 'get-rich-text' }),
  saveRichText: enabled => send<boolean>({ type: 'save-rich-text', enabled }),
  watchPageState(listener) {
    let tabId: number | undefined;
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => { tabId = tab?.id; });
    const onMessage = (message: { type?: string; tabId?: number; state?: PageState }) => {
      if (message.type === 'pagelet-ui-state' && message.tabId === tabId && message.state) listener(message.state);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  },
  getUpdateState: () => send<UpdateState>({ type: 'get-update-state' }),
  checkUpdate: () => send<UpdateState>({ type: 'check-update' }),
  dismissUpdate: version => send<UpdateState>({ type: 'dismiss-update', version }),
};
