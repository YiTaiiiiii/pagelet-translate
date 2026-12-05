import { useEffect, useState } from 'react';
import type { UiBridge } from '../shared/settings';
import { type UsageRecord } from '../shared/usage';
import { Icon } from './Icons';
import s from './ui.module.css';

const formatNumber = (value: number | null) => value === null ? '—' : value.toLocaleString('zh-CN', { maximumFractionDigits: 0 });

export function Usage({ bridge, current }: { bridge: UiBridge; current?: import('../shared/engine').PageUsage }) {
  const [records, setRecords] = useState<UsageRecord[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(bridge.getUsage));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void bridge.getUsage?.().then(value => { if (active) setRecords(value); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : '消耗记录读取失败。'); })
      .finally(() => { if (active) setLoading(false); });
    const stop = bridge.watchUsage?.(value => { if (active) setRecords(value); });
    return () => { active = false; stop?.(); };
  }, [bridge]);

  function sum(key: 'inputTokens' | 'outputTokens' | 'totalTokens' | 'cacheReadTokens' | 'cacheMissTokens') {
    const known = records.flatMap(record => record[key] === null ? [] : [record[key]]);
    return known.length ? formatNumber(known.reduce((a, b) => a + b, 0)) + (known.length < records.length ? '+' : '') : '—';
  }

  const summary = error
    ? '读取失败'
    : loading
      ? '读取中…'
      : current && current.requests > 0
        ? `本页 ${current.requests} 次 · ${formatNumber(current.input + current.output)}${current.unknown ? '+' : ''} token`
        : records.length
          ? `近 ${records.length} 次 · ${sum('totalTokens')} token`
          : '暂无记录';

  return (
    <div className={s.usage}>
      <button type="button" className={s.usageToggle} aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span className={s.usageToggleLeft}>
          <Icon name="chevron" size={13} style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 120ms ease' }} />
          <span>消耗记录</span>
        </span>
        <span className={s.usageToggleMeta}>{summary}</span>
      </button>
      {open && (
        error ? <p className={s.error}>{error}</p> : (
          <div className={s.usageBody}>
            {current && current.requests > 0 && (
              <p className={s.usagePageLine}>
                本页输入 {formatNumber(current.input)} · 输出 {formatNumber(current.output)} · 命中 {formatNumber(current.hit)}{current.unknown ? ` · ${current.unknown} 次未知` : ''}
              </p>
            )}
            <div className={s.usageTotals}>
              <div className={s.usageStat}><span>输入</span><strong>{sum('inputTokens')}</strong></div>
              <div className={s.usageStat}><span>输出</span><strong>{sum('outputTokens')}</strong></div>
              <div className={s.usageStat}><span>缓存命中</span><strong>{sum('cacheReadTokens')}</strong></div>
              <div className={s.usageStat}><span>未命中</span><strong>{sum('cacheMissTokens')}</strong></div>
            </div>
            {!!records.length && (
              <div className={s.usageRows}>
                <table>
                  <thead>
                    <tr><th>请求</th><th>输入/输出</th><th>命中</th><th>TPS</th></tr>
                  </thead>
                  <tbody>
                    {[...records].reverse().map(record => (
                      <tr key={record.id}>
                        <td>
                          {new Date(record.startedAt).toLocaleTimeString('zh-CN', { hour12: false })}
                          <small>
                            {record.kind === 'connection' ? '测试' : '翻译'} · {(record.durationMs / 1000).toFixed(1)}s
                            {record.firstContentMs != null ? ` · 首字 ${(record.firstContentMs / 1000).toFixed(1)}s` : ''}
                            {record.status !== 'ok' ? (record.status === 'cancelled' ? ' · 取消' : ' · 失败') : ''}
                          </small>
                        </td>
                        <td>{formatNumber(record.inputTokens)}/{formatNumber(record.outputTokens)}</td>
                        <td>{formatNumber(record.cacheReadTokens)}</td>
                        <td>{record.averageTps === null ? '—' : record.averageTps.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className={s.usageNote}>仅本机保存最近 {records.length}/100 次请求。“—”表示接口未返回。</p>
          </div>
        )
      )}
    </div>
  );
}
