import s from './ui.module.css';

// Neutral monochrome mark echoing the original bilingual line motif.
export function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <rect x="2" y="2" width="124" height="124" rx="28" fill="var(--logo-bg)" />
      <g strokeLinecap="round" strokeWidth="13">
        <path d="M30 38h68M30 76h68" stroke="var(--logo-fg)" />
        <path d="M30 57h42M30 95h34" stroke="var(--logo-muted)" />
      </g>
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={s.brand}>
      <span className={s.mark}><Logo size={compact ? 28 : 34} /></span>
      <div>
        <span className={s.brandName}>原页</span>
        {!compact && <span className={s.brandSub}>PAGELET</span>}
      </div>
    </div>
  );
}
