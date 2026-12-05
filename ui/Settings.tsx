import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  THINKING_LEVELS,
  allowsEmptyKey,
  applyActiveProfile,
  cleanEndpointInput,
  hydrateSettings,
  parseProfile,
  parseSettings,
  previewRequestUrl,
  type ApiFormat,
  type DisplayMode,
  type ServiceProfile,
  type Settings as SettingsValue,
  type Thinking,
  type UiBridge,
} from '../shared/settings';
import { CUSTOM_PROVIDER, PROVIDERS, providerById, resolveProvider } from '../shared/providers';
import { LANGUAGES, type LanguagePair } from '../shared/languages';
import { RELEASES_URL, emptyUpdateState, type UpdateState } from '../shared/update';
import { Brand } from './Brand';
import { Icon } from './Icons';
import s from './ui.module.css';
import { BUILD_VERSION, ExtensionUpdateError } from '../shared/runtime';

const THINKING_NAMES: Record<Thinking, string> = {
  default: '默认（兼容）',
  off: '关闭',
  low: '低',
  medium: '中',
  high: '高',
};
const FORMATS: [ApiFormat, string][] = [['openai', 'OpenAI 兼容'], ['anthropic', 'Anthropic 兼容']];

function makeProfileId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : `p-${Date.now().toString(36)}`;
}

function hydrateProfiles(raw: SettingsValue): SettingsValue {
  const hydrated = hydrateSettings(raw);
  const profiles = hydrated.profiles.map(p => ({ ...p, provider: resolveProvider(p) }));
  return applyActiveProfile({ ...hydrated, profiles }, hydrated.activeProfileId);
}

function formatCheckedAt(iso: string | null): string {
  if (!iso) return '尚未检查';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '尚未检查';
  return `上次检查 ${date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

export function Settings({ bridge }: { bridge: UiBridge }) {
  const [saved, setSaved] = useState<SettingsValue>(DEFAULT_SETTINGS);
  const [profiles, setProfiles] = useState<ServiceProfile[]>(DEFAULT_SETTINGS.profiles);
  const [activeId, setActiveId] = useState<string>(DEFAULT_SETTINGS.activeProfileId);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_SETTINGS.activeProfileId);
  const [showKey, setShowKey] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<'test' | 'save' | 'models' | null>(null);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [endpointNote, setEndpointNote] = useState<{ text: string; suggestedFormat?: ApiFormat } | null>(null);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [modelFilter, setModelFilter] = useState('');
  const [shortcut, setShortcut] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const [autoSites, setAutoSites] = useState<string[]>([]);
  const [siteInput, setSiteInput] = useState('');
  const [siteError, setSiteError] = useState('');
  const [siteBusy, setSiteBusy] = useState(false);
  const [rich, setRich] = useState(true);
  const [richBusy, setRichBusy] = useState(false);
  const [richError, setRichError] = useState('');
  const [update, setUpdate] = useState<UpdateState>(() => emptyUpdateState(BUILD_VERSION));
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateNote, setUpdateNote] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    bridge.getRichText?.().then(value => { if (active) setRich(value); }).catch(() => {});
    return () => { active = false; };
  }, [bridge]);

  async function changeRich(enabled: boolean) {
    if (!bridge.saveRichText) return;
    setRichBusy(true); setRichError('');
    try { setRich(await bridge.saveRichText(enabled)); }
    catch (err) { setRichError(err instanceof Error ? err.message : '富文本译文设置未能保存，请重试。'); }
    finally { setRichBusy(false); }
  }
  useEffect(() => {
    let active = true;
    Promise.all([
      bridge.getSettings(),
      bridge.getShortcut(),
      bridge.getAutoSites ? bridge.getAutoSites().catch(() => []) : Promise.resolve([]),
      bridge.getUpdateState ? bridge.getUpdateState().catch(() => emptyUpdateState(BUILD_VERSION)) : Promise.resolve(emptyUpdateState(BUILD_VERSION)),
    ]).then(([rawSettings, key, sites, updateState]) => {
      if (!active) return;
      const hydrated = hydrateProfiles(rawSettings);
      setSaved(hydrated);
      setProfiles(hydrated.profiles);
      setActiveId(hydrated.activeProfileId);
      setSelectedId(hydrated.activeProfileId);
      setShortcut(key);
      setAutoSites(sites);
      setUpdate(updateState);
      setReady(true);
    }).catch(err => {
      if (!active) return;
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '读取设置失败，请重新打开。' });
      setNeedsReload(err instanceof ExtensionUpdateError);
    });
    // Keep preferences in sync if changed concurrently from the toolbar popup.
    const unwatch = bridge.watchSettings?.(latest => {
      if (!active) return;
      setSaved(previous => ({
        ...previous,
        sourceLanguage: latest.sourceLanguage,
        targetLanguage: latest.targetLanguage,
        mode: latest.mode,
        showProgress: latest.showProgress,
        autoCheckUpdate: latest.autoCheckUpdate,
      }));
    });
    return () => { active = false; unwatch?.(); };
  }, [bridge]);

  const current = useMemo(
    () => profiles.find(p => p.id === selectedId) ?? profiles[0] ?? DEFAULT_SETTINGS.profiles[0]!,
    [profiles, selectedId],
  );
  const preset = providerById(current.provider);
  const isActive = current.id === activeId;
  const localNoKey = useMemo(() => allowsEmptyKey(current.endpoint), [current.endpoint]);
  const dirty = useMemo(
    () => activeId !== saved.activeProfileId || JSON.stringify(profiles) !== JSON.stringify(saved.profiles),
    [activeId, profiles, saved],
  );
  const requestUrl = useMemo(() => previewRequestUrl(current.endpoint, current.format), [current.endpoint, current.format]);
  const visibleFetched = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    return q ? fetchedModels.filter(id => id.toLowerCase().includes(q)) : fetchedModels;
  }, [fetchedModels, modelFilter]);

  function selectTab(id: string) {
    setSelectedId(id);
    setShowKey(false);
    setStatus(null);
    setEndpointNote(null);
    setFetchedModels([]);
    setModelFilter('');
  }

  function patchCurrent(patch: Partial<ServiceProfile>) {
    const custom = 'endpoint' in patch || 'format' in patch;
    const resetsTest = 'endpoint' in patch || 'format' in patch || 'apiKey' in patch || 'model' in patch || 'thinking' in patch;
    setProfiles(list => list.map(item => (
      item.id === current.id
        ? {
          ...item,
          ...patch,
          ...(custom ? { provider: CUSTOM_PROVIDER } : {}),
          ...(resetsTest ? { testedAt: null } : {}),
        }
        : item
    )));
    setStatus(null);
  }

  function chooseProvider(id: string) {
    const next = providerById(id);
    setStatus(null);
    setEndpointNote(null);
    setFetchedModels([]);
    setModelFilter('');
    if (!next) {
      patchCurrent({ provider: CUSTOM_PROVIDER, thinking: 'default' });
      return;
    }
    const previousPreset = providerById(current.provider);
    const shouldRename = !current.name.trim() || current.name === previousPreset?.name || /^自定义服务/.test(current.name) || current.name === '新配置';
    // Never carry an old API key to a different provider host.
    setProfiles(list => list.map(item => (
      item.id === current.id
        ? {
          ...item,
          name: shouldRename ? next.name : item.name,
          provider: next.id,
          format: next.format,
          endpoint: next.endpoint,
          model: next.models[0] ?? '',
          thinking: next.thinking,
          apiKey: '',
          testedAt: null,
        }
        : item
    )));
  }

  function addProfile() {
    const id = makeProfileId();
    const fresh: ServiceProfile = {
      id,
      name: `自定义服务 ${profiles.length + 1}`,
      provider: CUSTOM_PROVIDER,
      format: 'openai',
      endpoint: '',
      apiKey: '',
      model: '',
      thinking: 'default',
      testedAt: null,
    };
    setProfiles(list => [...list, fresh]);
    selectTab(id);
  }

  async function deleteCurrent() {
    if (profiles.length <= 1) return;
    setStatus(null);
    const wasPersisted = saved.profiles.some(item => item.id === current.id);
    const remaining = profiles.filter(item => item.id !== current.id);
    const nextActiveId = activeId === current.id ? remaining[0]!.id : activeId;
    const nextSelectedId = remaining[0]!.id;
    if (!wasPersisted) {
      setProfiles(remaining);
      setActiveId(nextActiveId);
      selectTab(nextSelectedId);
      return;
    }
    try {
      const candidate = applyActiveProfile({ ...saved, profiles: remaining, activeProfileId: nextActiveId }, nextActiveId);
      const parsed = parseSettings(candidate);
      setBusy('save');
      await bridge.saveSettings(parsed);
      const hydrated = hydrateProfiles(parsed);
      setSaved(hydrated);
      setProfiles(hydrated.profiles);
      setActiveId(hydrated.activeProfileId);
      selectTab(hydrated.profiles.some(p => p.id === nextSelectedId) ? nextSelectedId : hydrated.activeProfileId);
      setStatus({ type: 'success', text: '已删除配置并保存。' });
    } catch (err) {
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '删除失败，请先补全保留的生效配置。' });
    } finally {
      setBusy(null);
    }
  }

  function handleEndpointBlur() {
    if (!current.endpoint.trim()) { setEndpointNote(null); return; }
    const cleaned = cleanEndpointInput(current.endpoint, current.format);
    if (cleaned.cleaned && cleaned.endpoint !== current.endpoint) {
      patchCurrent({ endpoint: cleaned.endpoint });
      setEndpointNote({
        text: cleaned.suggestedFormat
          ? `已自动移除接口路径后缀，该地址看起来是 ${cleaned.suggestedFormat === 'anthropic' ? 'Anthropic' : 'OpenAI'} 格式。`
          : '已自动移除接口路径后缀，保留服务根地址。',
        suggestedFormat: cleaned.suggestedFormat,
      });
    }
  }

  async function runTest() {
    setStatus(null);
    try {
      const checked = parseProfile(current, true);
      const nextProfiles = profiles.map(item => (item.id === current.id ? checked : item));
      const payload = applyActiveProfile({ ...saved, profiles: nextProfiles, activeProfileId: checked.id }, checked.id);
      setBusy('test');
      const result = await bridge.testConnection(payload);
      const testedProfiles = nextProfiles.map(item => (item.id === current.id ? { ...checked, testedAt: result.testedAt } : item));
      setProfiles(testedProfiles);
      const toPersist = applyActiveProfile({ ...saved, profiles: testedProfiles, activeProfileId: activeId }, activeId);
      let autoSaved = false;
      try {
        const parsed = parseSettings(toPersist);
        await bridge.saveSettings(parsed);
        const hydrated = hydrateProfiles(parsed);
        setSaved(hydrated);
        setProfiles(hydrated.profiles);
        autoSaved = true;
      } catch {
        autoSaved = false;
      }
      const latency = result.latencyMs ? `（${(result.latencyMs / 1000).toFixed(2)}s）` : '';
      setStatus({
        type: 'success',
        text: `连接成功${latency}，${checked.model} 已返回文字。${autoSaved ? '配置已自动保存。' : '点击保存设置即可生效。'}`,
      });
    } catch (err) {
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '连接测试失败，请重试。' });
    } finally { setBusy(null); }
  }

  async function runSave(targetActiveId = activeId) {
    setStatus(null);
    try {
      const activatingCurrent = targetActiveId === current.id;
      const checkedCurrent = parseProfile(current, activatingCurrent || Boolean(current.apiKey.trim()));
      const nextProfiles = profiles.map(item => (item.id === current.id ? checkedCurrent : item));
      const candidate = applyActiveProfile({ ...saved, profiles: nextProfiles, activeProfileId: targetActiveId }, targetActiveId);
      const parsed = parseSettings(candidate);
      setBusy('save');
      await bridge.saveSettings(parsed);
      const hydrated = hydrateProfiles(parsed);
      setSaved(hydrated);
      setProfiles(hydrated.profiles);
      setActiveId(hydrated.activeProfileId);
      setStatus({ type: 'success', text: '配置已保存到本机。' });
    } catch (err) {
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '保存失败，请重试。' });
    } finally { setBusy(null); }
  }

  async function runFetchModels() {
    if (!bridge.fetchModels) return;
    setStatus(null);
    try {
      setBusy('models');
      const list = await bridge.fetchModels({ format: current.format, endpoint: current.endpoint, apiKey: current.apiKey });
      setFetchedModels(list);
      setModelFilter('');
    } catch (err) {
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '获取模型列表失败。' });
    } finally { setBusy(null); }
  }

  async function savePreference(patch: Partial<Pick<SettingsValue, 'sourceLanguage' | 'targetLanguage' | 'mode' | 'showProgress' | 'autoCheckUpdate'>>) {
    const next = { ...saved, ...patch };
    setSaved(next);
    try {
      if (bridge.savePreferences) {
        await bridge.savePreferences(patch);
      } else {
        if (patch.mode) await bridge.saveMode(patch.mode);
        if (patch.sourceLanguage || patch.targetLanguage) {
          await bridge.saveLanguages({ sourceLanguage: next.sourceLanguage, targetLanguage: next.targetLanguage });
        }
      }
    } catch (err) {
      setStatus({ type: 'error', text: err instanceof Error ? err.message : '偏好设置保存失败。' });
    }
  }

  async function handleAddSite(event: React.FormEvent) {
    event.preventDefault();
    if (!bridge.addAutoSite || !siteInput.trim()) return;
    setSiteError(''); setSiteBusy(true);
    try {
      const next = await bridge.addAutoSite(siteInput);
      setAutoSites(next);
      setSiteInput('');
    } catch (err) {
      setSiteError(err instanceof Error ? err.message : '添加网站失败。');
    } finally { setSiteBusy(false); }
  }

  async function handleRemoveSite(site: string) {
    if (!bridge.removeAutoSite) return;
    setSiteError(''); setSiteBusy(true);
    try {
      setAutoSites(await bridge.removeAutoSite(site));
    } catch (err) {
      setSiteError(err instanceof Error ? err.message : '移除网站失败。');
    } finally { setSiteBusy(false); }
  }

  async function handleCheckUpdate() {
    if (!bridge.checkUpdate) return;
    setUpdateNote(null); setUpdateBusy(true);
    try {
      const next = await bridge.checkUpdate();
      setUpdate(next);
      if (!next.hasUpdate) {
        setUpdateNote({ type: 'success', text: `当前 v${BUILD_VERSION} 已是最新版本。` });
      }
    } catch (err) {
      setUpdateNote({ type: 'error', text: err instanceof Error ? err.message : '检查更新失败，请稍后重试。' });
    } finally { setUpdateBusy(false); }
  }

  async function handleDismissUpdate() {
    if (!bridge.dismissUpdate || !update.latestVersion) return;
    try {
      setUpdate(await bridge.dismissUpdate(update.latestVersion));
    } catch { /* ignore */ }
  }

  const locked = !ready || !!busy;
  const formattedShortcut = shortcut ? shortcut.replace('Alt', /Mac/.test(navigator.platform) ? '⌥' : 'Alt').replaceAll('+', ' ') : '未设置';
  const showUpdateBanner = Boolean(update.hasUpdate && update.latestVersion);

  return (
    <div className={s.settingsPage}>
      <div className={s.settingsShell}>
        <header className={s.settingsHeader}>
          <Brand compact />
          <span className={s.version}>v{BUILD_VERSION}</span>
        </header>

        <main className={s.settingsMain}>
          <div className={s.pageHeading}>
            <h1 className={s.settingsTitle}>设置</h1>
            <p className={s.settingsIntro}>管理模型服务、阅读偏好与自动翻译网站。</p>
          </div>

          <section className={s.sectionCard} aria-label="模型服务配置">
            <div className={s.sectionHeader}>
              <div>
                <h2 className={s.sectionTitle}>模型服务</h2>
                <p className={s.sectionDesc}>可保存多套配置并随时切换，API Key 互不覆盖。</p>
              </div>
              {dirty && <span className={s.dirtyBadge}>有未保存更改</span>}
            </div>

            <div className={s.profileStrip} role="tablist" aria-label="已保存的服务配置">
              {profiles.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === current.id}
                  className={`${s.profileTab} ${item.id === current.id ? s.profileTabSelected : ''}`}
                  onClick={() => selectTab(item.id)}
                >
                  {item.id === activeId && <i className={s.activeDot} title="当前使用" />}
                  <span className={s.profileTabName}>{item.name || '未命名配置'}</span>
                </button>
              ))}
              <button type="button" className={s.addProfileBtn} onClick={addProfile} disabled={locked}>
                <Icon name="plus" size={14} />新增配置
              </button>
            </div>

            <form className={s.sectionBody} onSubmit={event => { event.preventDefault(); void runSave(); }}>
              <div className={s.profileMetaRow}>
                <div className={s.profileNameField}>
                  <label className={s.label} htmlFor="profile-name">配置名称</label>
                  <input
                    id="profile-name"
                    className={s.textInput}
                    value={current.name}
                    onChange={event => patchCurrent({ name: event.target.value })}
                    placeholder="例如：DeepSeek / 公司中转站"
                    disabled={locked}
                  />
                </div>
                <div className={s.profileMetaActions}>
                  {isActive ? (
                    <span className={s.activeBadge}><i className={s.activeDot} />当前使用</span>
                  ) : (
                    <button
                      type="button"
                      className={s.secondaryButton}
                      style={{ height: 32, padding: '0 10px', fontSize: 12 }}
                      disabled={locked}
                      onClick={() => void runSave(current.id)}
                    >
                      设为当前使用
                    </button>
                  )}
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      className={`${s.ghostButton} ${s.dangerGhost}`}
                      aria-label="删除此配置"
                      disabled={locked}
                      onClick={() => void deleteCurrent()}
                    >
                      <Icon name="trash" size={14} />删除
                    </button>
                  )}
                </div>
              </div>

              <div className={s.fieldRow}>
                <div>
                  <label className={s.label} htmlFor="provider">服务商</label>
                  <div className={s.selectWrap}>
                    <select id="provider" value={current.provider} onChange={event => chooseProvider(event.target.value)} disabled={locked}>
                      {PROVIDERS.map(provider => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
                      <option value={CUSTOM_PROVIDER}>自定义兼容接口</option>
                    </select>
                    <Icon name="chevron" size={13} />
                  </div>
                </div>
                <div>
                  <span className={s.label} id="format-label">接口格式</span>
                  <div className={`${s.segmented} ${s.formatSwitch}`} role="group" aria-labelledby="format-label">
                    {FORMATS.map(([format, name]) => (
                      <button
                        key={format}
                        type="button"
                        aria-pressed={current.format === format}
                        onClick={() => current.format !== format && patchCurrent({ format })}
                        disabled={locked}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={s.field}>
                <label className={s.label} htmlFor="endpoint">API 服务地址</label>
                <input
                  className={s.textInput}
                  id="endpoint"
                  type="url"
                  value={current.endpoint}
                  onChange={event => { patchCurrent({ endpoint: event.target.value }); setEndpointNote(null); }}
                  onBlur={handleEndpointBlur}
                  placeholder={current.format === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.deepseek.com'}
                  disabled={locked}
                  spellCheck={false}
                />
                {requestUrl && <p className={s.urlPreview}>实际请求：{requestUrl}</p>}
                {endpointNote && (
                  <div className={s.inlineNotice}>
                    <span>{endpointNote.text}</span>
                    {endpointNote.suggestedFormat && (
                      <button
                        type="button"
                        className={s.inlineAction}
                        onClick={() => { patchCurrent({ format: endpointNote.suggestedFormat! }); setEndpointNote(null); }}
                      >
                        切换为 {endpointNote.suggestedFormat === 'anthropic' ? 'Anthropic 兼容' : 'OpenAI 兼容'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className={s.field}>
                <div className={s.labelRow}>
                  <label className={s.label} htmlFor="api-key">API Key</label>
                  {preset?.keyUrl && (
                    <a href={preset.keyUrl} target="_blank" rel="noreferrer">
                      获取 Key<Icon name="external" size={12} />
                    </a>
                  )}
                </div>
                <div className={s.inputWrap}>
                  <Icon name="key" size={15} />
                  <input
                    id="api-key"
                    type={showKey ? 'text' : 'password'}
                    value={current.apiKey}
                    onChange={event => patchCurrent({ apiKey: event.target.value })}
                    placeholder={localNoKey ? '本机或局域网服务可留空' : '粘贴你的 API Key'}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={locked}
                    aria-describedby="key-help"
                  />
                  <button
                    type="button"
                    className={s.iconButton}
                    aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    onClick={() => setShowKey(previous => !previous)}
                  >
                    <Icon name={showKey ? 'eyeOff' : 'eye'} size={16} />
                  </button>
                </div>
                <p className={s.fieldHint} id="key-help">
                  仅保存在本机，用于连接你指定的模型服务。{preset?.note && <><br />{preset.note}</>}
                </p>
              </div>

              <div className={`${s.fieldModelRow} ${s.field}`}>
                <div>
                  <label className={s.label} htmlFor="model">模型 ID</label>
                  <div className={s.modelInputGroup}>
                    <input
                      className={s.textInput}
                      id="model"
                      value={current.model}
                      onChange={event => patchCurrent({ model: event.target.value })}
                      placeholder="输入或选择模型 ID"
                      autoComplete="off"
                      spellCheck={false}
                      disabled={locked}
                      aria-required="true"
                    />
                    {bridge.fetchModels && (
                      <button
                        type="button"
                        className={`${s.secondaryButton} ${s.fetchButton}`}
                        disabled={locked || !current.endpoint.trim() || (!current.apiKey.trim() && !localNoKey)}
                        onClick={() => void runFetchModels()}
                        title="从接口 /models 拉取可用模型"
                      >
                        <Icon name="refresh" size={13} />
                        {busy === 'models' ? '拉取中…' : '拉取'}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className={s.label} htmlFor="thinking">思考强度</label>
                  <div className={s.selectWrap}>
                    <select
                      id="thinking"
                      value={current.thinking}
                      onChange={event => patchCurrent({ thinking: event.target.value as Thinking })}
                      disabled={locked}
                      aria-describedby="thinking-help"
                    >
                      {THINKING_LEVELS.map(level => <option key={level} value={level}>{THINKING_NAMES[level]}</option>)}
                    </select>
                    <Icon name="chevron" size={13} />
                  </div>
                </div>
              </div>

              {preset && preset.models.length > 0 && (
                <div className={s.modelChips} aria-label="推荐模型">
                  {preset.models.map(modelId => (
                    <button
                      key={modelId}
                      type="button"
                      className={`${s.modelChip} ${current.model === modelId ? s.modelChipActive : ''}`}
                      onClick={() => patchCurrent({ model: modelId })}
                    >
                      {modelId}
                    </button>
                  ))}
                </div>
              )}

              {fetchedModels.length > 0 && (
                <div className={s.fetchedList}>
                  <div className={s.fetchedHeader}>
                    <input
                      type="search"
                      className={`${s.textInput} ${s.fetchedSearch}`}
                      placeholder={`筛选已拉取的 ${fetchedModels.length} 个模型…`}
                      value={modelFilter}
                      onChange={event => setModelFilter(event.target.value)}
                    />
                    <button type="button" className={s.ghostButton} onClick={() => setFetchedModels([])}>收起</button>
                  </div>
                  <div className={s.fetchedOptions}>
                    {visibleFetched.slice(0, 60).map(modelId => (
                      <button
                        key={modelId}
                        type="button"
                        className={`${s.modelChip} ${current.model === modelId ? s.modelChipActive : ''}`}
                        onClick={() => { patchCurrent({ model: modelId }); setFetchedModels([]); }}
                      >
                        {modelId}
                      </button>
                    ))}
                    {!visibleFetched.length && <span className={s.fieldHint}>没有匹配的模型。</span>}
                  </div>
                </div>
              )}

              <p className={s.fieldHint} id="thinking-help">
                “默认”不发送思考参数，对中转站和兼容接口最友好；支持关闭的服务选“关闭”可加快首段速度。
              </p>

              <div className={s.formActions}>
                <button type="button" className={s.secondaryButton} disabled={locked} onClick={() => void runTest()}>
                  {busy === 'test' ? '正在测试…' : '测试连接'}
                </button>
                <button type="submit" className={s.primaryButton} disabled={locked}>
                  <span>{busy === 'save' ? '正在保存…' : '保存设置'}</span>
                </button>
              </div>

              {status && (
                <div className={status.type === 'error' ? s.errorBox : s.successBox} role={status.type === 'error' ? 'alert' : 'status'}>
                  {status.type === 'success' && <Icon name="check" size={16} />}
                  <span>{status.text}</span>
                </div>
              )}
              {needsReload && bridge.reloadExtension && (
                <button type="button" className={s.secondaryButton} style={{ marginTop: 12 }} onClick={() => bridge.reloadExtension?.()}>
                  重新加载扩展
                </button>
              )}
            </form>
          </section>

          <section className={s.sectionCard} aria-label="阅读与显示偏好">
            <div className={s.sectionHeader}>
              <div>
                <h2 className={s.sectionTitle}>阅读与显示</h2>
                <p className={s.sectionDesc}>默认翻译语言、排版方式与网页内提示。</p>
              </div>
            </div>
            <div>
              <div className={s.prefRow}>
                <div className={s.prefInfo}>
                  <strong>默认语言</strong>
                  <p>新建标签页开始翻译时使用的语言方向。</p>
                </div>
                <div className={s.prefLangs}>
                  <div className={s.selectWrap}>
                    <select
                      aria-label="默认源语言"
                      value={saved.sourceLanguage}
                      disabled={!ready}
                      onChange={event => void savePreference({ sourceLanguage: event.target.value as LanguagePair['sourceLanguage'] })}
                    >
                      <option value="auto">自动检测</option>
                      {Object.entries(LANGUAGES).map(([code, lang]) => <option key={code} value={code}>{lang.label}</option>)}
                    </select>
                    <Icon name="chevron" size={12} />
                  </div>
                  <Icon name="arrow" size={14} />
                  <div className={s.selectWrap}>
                    <select
                      aria-label="默认目标语言"
                      value={saved.targetLanguage}
                      disabled={!ready}
                      onChange={event => void savePreference({ targetLanguage: event.target.value as LanguagePair['targetLanguage'] })}
                    >
                      {Object.entries(LANGUAGES).map(([code, lang]) => <option key={code} value={code}>{lang.label}</option>)}
                    </select>
                    <Icon name="chevron" size={12} />
                  </div>
                </div>
              </div>

              <div className={s.prefRow}>
                <div className={s.prefInfo}>
                  <strong>默认显示方式</strong>
                  <p>双语对照保留原文，仅看译文直接替换段落文字。</p>
                </div>
                <div className={s.prefControl}>
                  <div className={s.segmented} role="group" aria-label="默认显示方式">
                    {(['bilingual', 'translated'] as DisplayMode[]).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        disabled={!ready}
                        aria-pressed={saved.mode === mode}
                        onClick={() => saved.mode !== mode && void savePreference({ mode })}
                      >
                        {mode === 'bilingual' ? '双语对照' : '仅看译文'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={s.prefRow}>
                <div className={s.prefInfo}>
                  <strong>页面角落进度提示</strong>
                  <p>等待翻译或出现失败段落时，在页面右下角显示轻量状态条。</p>
                </div>
                <label className={s.switch}>
                  <input
                    type="checkbox"
                    aria-label="页面角落进度提示"
                    checked={saved.showProgress}
                    disabled={!ready}
                    onChange={event => void savePreference({ showProgress: event.target.checked })}
                  />
                  <span className={s.switchTrack} />
                </label>
              </div>

              {bridge.saveRichText && (
                <div className={s.prefRow}>
                  <div className={s.prefInfo}>
                    <strong>富文本译文</strong>
                    <p>双语对照时保留原文链接、加粗与行内样式；关闭后显示纯文本。</p>
                    {richError && <p className={s.error} role="alert">{richError}</p>}
                  </div>
                  <label className={s.switch}>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label="富文本译文"
                      checked={rich}
                      disabled={!ready || richBusy}
                      onChange={event => void changeRich(event.target.checked)}
                    />
                    <span className={s.switchTrack} />
                  </label>
                </div>
              )}
            </div>
          </section>

          {bridge.getAutoSites && (
            <section className={s.sectionCard} aria-label="自动翻译网站">
              <div className={s.sectionHeader}>
                <div>
                  <h2 className={s.sectionTitle}>自动翻译网站</h2>
                  <p className={s.sectionDesc}>以下网站打开后会自动开始翻译，可在此集中管理。</p>
                </div>
              </div>
              <div className={s.sectionBody}>
                {autoSites.length > 0 ? (
                  <div className={s.autoSitesList}>
                    {autoSites.map(site => (
                      <div key={site} className={s.autoSiteItem}>
                        <span className={s.autoSiteHost}><Icon name="globe" size={14} />{site}</span>
                        <button type="button" className={`${s.ghostButton} ${s.dangerGhost}`} disabled={siteBusy} onClick={() => void handleRemoveSite(site)}>
                          移除
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={s.emptyState}>尚未添加自动翻译网站，可在工具栏面板勾选或下方手动添加。</p>
                )}
                <form className={s.autoSiteForm} onSubmit={event => void handleAddSite(event)}>
                  <input
                    className={s.textInput}
                    value={siteInput}
                    onChange={event => { setSiteInput(event.target.value); setSiteError(''); }}
                    placeholder="输入域名，例如 github.com"
                    disabled={siteBusy}
                    aria-label="添加自动翻译网站"
                  />
                  <button type="submit" className={s.secondaryButton} disabled={siteBusy || !siteInput.trim()}>
                    添加网站
                  </button>
                </form>
                {siteError && <div className={s.errorBox} role="alert"><span>{siteError}</span></div>}
              </div>
            </section>
          )}

          <section className={s.sectionCard} aria-label="快捷键">
            <div className={s.shortcutRow}>
              <div>
                <strong>翻译 / 恢复原文</strong>
                <p>在 Chrome 扩展快捷键设置中自定义。</p>
              </div>
              <button type="button" className={s.shortcutButton} onClick={() => bridge.openShortcuts()} aria-label="更改快捷键">
                <kbd>{formattedShortcut}</kbd>
                <Icon name="external" size={13} />
              </button>
            </div>
          </section>

          {bridge.checkUpdate && (
            <section className={s.sectionCard} aria-label="版本与更新">
              <div className={s.sectionHeader}>
                <div>
                  <h2 className={s.sectionTitle}>版本与更新</h2>
                  <p className={s.sectionDesc}>当前版本 v{BUILD_VERSION} · {formatCheckedAt(update.checkedAt)}</p>
                </div>
                <div className={s.updateRowActions}>
                  <a className={s.updateSecondaryLink} href={RELEASES_URL} target="_blank" rel="noreferrer">
                    Releases<Icon name="external" size={11} />
                  </a>
                  <button type="button" className={s.secondaryButton} style={{ height: 30, padding: '0 10px', fontSize: 12 }} disabled={updateBusy} onClick={() => void handleCheckUpdate()}>
                    {updateBusy ? '检查中…' : '检查更新'}
                  </button>
                </div>
              </div>
              <div>
                <div className={s.prefRow}>
                  <div className={s.prefInfo}>
                    <strong>自动检查 GitHub 新版本</strong>
                    <p>每天定时检查一次公开 Release，仅在发现新版本时给出轻量提示，不上传任何本地信息。</p>
                  </div>
                  <label className={s.switch}>
                    <input
                      type="checkbox"
                      aria-label="自动检查 GitHub 新版本"
                      checked={saved.autoCheckUpdate}
                      disabled={!ready}
                      onChange={event => void savePreference({ autoCheckUpdate: event.target.checked })}
                    />
                    <span className={s.switchTrack} />
                  </label>
                </div>
                {(showUpdateBanner || updateNote) && (
                  <div className={s.sectionBody} style={{ paddingTop: 0 }}>
                    {showUpdateBanner && (
                      <div className={s.updateBanner}>
                        <div className={s.updateBannerTop}>
                          <strong>发现新版本 v{update.latestVersion}</strong>
                          {update.publishedAt && <span className={s.updateBannerDate}>{new Date(update.publishedAt).toLocaleDateString('zh-CN')}</span>}
                        </div>
                        {update.notes && <p className={s.updateNotes}>{update.notes}</p>}
                        <div className={s.updateActions}>
                          {update.downloadUrl && (
                            <a className={s.updateLinkBtn} href={update.downloadUrl} target="_blank" rel="noreferrer">
                              下载安装包<Icon name="external" size={12} />
                            </a>
                          )}
                          <a className={s.updateSecondaryLink} href={update.releaseUrl} target="_blank" rel="noreferrer">
                            查看发布说明<Icon name="external" size={11} />
                          </a>
                          {update.dismissedVersion !== update.latestVersion && bridge.dismissUpdate && (
                            <button type="button" className={s.ghostButton} onClick={() => void handleDismissUpdate()}>
                              忽略此版本
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {updateNote && (
                      <div className={updateNote.type === 'error' ? s.errorBox : s.successBox} role={updateNote.type === 'error' ? 'alert' : 'status'}>
                        {updateNote.type === 'success' && <Icon name="check" size={16} />}
                        <span>{updateNote.text}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          <p className={s.privacyLine}>
            <Icon name="shield" size={14} />
            配置与 API Key 仅保存在本机；网页文字只发往你指定的模型服务。
          </p>
        </main>
      </div>
    </div>
  );
}
