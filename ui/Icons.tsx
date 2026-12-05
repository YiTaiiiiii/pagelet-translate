import type { CSSProperties } from 'react';

type Name =
  | 'translate'
  | 'settings'
  | 'arrow'
  | 'swap'
  | 'chevron'
  | 'check'
  | 'key'
  | 'eye'
  | 'eyeOff'
  | 'external'
  | 'undo'
  | 'shield'
  | 'plus'
  | 'trash'
  | 'refresh'
  | 'globe';

const paths: Record<Name, React.ReactNode> = {
  translate: <><path d="m4 5 10 0M9 3v2M6 5c0 5 6 9 6 9M12 5c0 5-6 9-6 9m7 6 4-10 4 10m-6.5-3h5" /></>,
  settings: <><path d="m9.5 4 .7-2h3.6l.7 2 2 .9 2.1-.4 1.8 3.1-1.4 1.6v2.4l1.4 1.6-1.8 3.1-2.1-.4-2 .9-.7 2h-3.6l-.7-2-2-.9-2.1.4-1.8-3.1 1.4-1.6V9.2L3.1 7.6l1.8-3.1 2.1.4z" transform="translate(0 1)" /><circle cx="12" cy="11.5" r="3" /></>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  swap: <path d="M7 10h11l-3.5-3.5M17 14H6l3.5 3.5" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  check: <path d="m5 12 4.5 4.5L19 7" />,
  key: <><circle cx="8.5" cy="9.5" r="4.5" /><path d="m12 13 7.5 7.5m-3.5-3.5 2.5-2.5m-5 0 2.5-2.5" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="m3 3 18 18M10 5a10 10 0 0 1 12 7 18 18 0 0 1-3 4M6 6a21 21 0 0 0-4 6s4 7 10 7a11 11 0 0 0 4-1" /></>,
  external: <><path d="M14 4h6v6m0-6L10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5" /></>,
  undo: <path d="M4 10h10a5.5 5.5 0 0 1 0 11H9M4 10l4.5-4.5M4 10l4.5 4.5" transform="translate(0 -1.5)" />,
  shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12" /></>,
  refresh: <><path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5" /><path d="M20 4v4.5h-4.5" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3.5 12h17M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" /></>,
};

export function Icon({ name, size = 16, style }: { name: Name; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
      {paths[name]}
    </svg>
  );
}
