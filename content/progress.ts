// A restrained status pill in the page corner while paragraphs are being
// translated: progress while requests run, a short "done", and failures with
// retry / dismiss actions. Shadow root on <html>, outside page styles and
// extraction, adapting to the page's actual light/dark background.
import type { PageState } from '../shared/translation';

const STYLE = `
:host { all: initial; }
.chip {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483645;
  min-width: 124px; box-sizing: border-box; overflow: hidden;
  display: flex; align-items: center; gap: 8px;
  padding: 7px 11px 9px; border-radius: 8px;
  background: rgba(255, 255, 255, .92); color: #18181b;
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, .09), 0 0 0 1px rgba(24, 24, 27, .08);
  font: 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  opacity: 0; transform: translateY(5px);
  transition: opacity .16s ease-out, transform .16s ease-out;
  pointer-events: none;
}
.chip.shown { opacity: 1; transform: none; }
.chip.shown.interactive { pointer-events: auto; }
.text { flex: 1; white-space: nowrap; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
.actions { display: inline-flex; align-items: center; gap: 4px; }
.track { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(24, 24, 27, .07); }
.fill { height: 100%; width: 0; background: #18181b; transition: width .28s ease-out; }
.failed .fill { background: #b91c1c; }
button {
  all: unset; cursor: pointer; padding: 2px 7px; border-radius: 5px;
  font-size: 11px; font-weight: 500;
  color: #b91c1c; background: rgba(185, 28, 28, .09);
  transition: background-color .12s ease;
}
button:hover { background: rgba(185, 28, 28, .15); }
button:focus-visible { outline: 2px solid #52525b; outline-offset: 1px; }
.close { color: #71717a; background: transparent; padding: 2px 4px; font-size: 13px; line-height: 1; }
.close:hover { background: rgba(24, 24, 27, .07); color: #18181b; }
.chip[data-tone="dark"] {
  background: rgba(24, 24, 27, .92); color: #f4f4f5;
  box-shadow: 0 6px 20px rgba(0, 0, 0, .42), 0 0 0 1px rgba(255, 255, 255, .1);
}
.chip[data-tone="dark"] .track { background: rgba(255, 255, 255, .1); }
.chip[data-tone="dark"] .fill { background: #e4e4e7; }
.chip[data-tone="dark"].failed .fill { background: #f87171; }
.chip[data-tone="dark"] button { color: #fca5a5; background: rgba(248, 113, 113, .14); }
.chip[data-tone="dark"] button:hover { background: rgba(248, 113, 113, .22); }
.chip[data-tone="dark"] .close { color: #a1a1aa; background: transparent; }
.chip[data-tone="dark"] .close:hover { background: rgba(255, 255, 255, .1); color: #f4f4f5; }
@media (prefers-reduced-motion: reduce) { .chip, .fill { transition: none; } }`;

// Detect whether the current page itself is dark instead of blindly following
// OS color-scheme (which makes a dark pill pop up on a light website).
function pageTone(): 'light' | 'dark' {
  for (const el of [document.body, document.documentElement]) {
    if (!el) continue;
    const bg = getComputedStyle(el).backgroundColor;
    const match = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(bg);
    if (!match) continue;
    const alpha = match[4] === undefined ? 1 : Number(match[4]);
    if (alpha < 0.15) continue;
    const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance < 0.45 ? 'dark' : 'light';
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export class PageProgress {
  private host?: HTMLElement;
  private chip?: HTMLElement;
  private text?: HTMLElement;
  private fill?: HTMLElement;
  private actions?: HTMLElement;
  private enabled = true;
  private busySince = 0;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;
  private dismissed = false;
  private last?: PageState;
  constructor(private retry: () => void) {}
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.busySince = 0;
      this.hide();
    } else if (this.last) {
      this.update(this.last);
    }
  }
  update(state: PageState) {
    this.last = state;
    if (!this.enabled || !state.enabled) { this.busySince = 0; this.dismissed = false; this.hide(); return; }
    if (state.pending > 0) {
      this.dismissed = false;
      clearTimeout(this.hideTimer);
      // Cached pages finish at once; show progress only when genuinely waiting.
      if (!this.busySince) { this.busySince = performance.now(); clearTimeout(this.showTimer); this.showTimer = setTimeout(() => this.last && this.enabled && this.render(this.last), 800); }
      else if (this.visible()) this.render(state);
      return;
    }
    clearTimeout(this.showTimer);
    const wasBusy = this.busySince > 0; this.busySince = 0;
    if (state.failed > 0 && !this.dismissed && (wasBusy || this.visible())) { this.render(state); return; }
    if (this.visible() && state.failed === 0) {
      this.render(state);
      clearTimeout(this.hideTimer); this.hideTimer = setTimeout(() => this.hide(), 1200);
    }
  }
  hide() {
    clearTimeout(this.showTimer); clearTimeout(this.hideTimer);
    this.chip?.classList.remove('shown');
  }
  private visible() { return !!this.chip?.classList.contains('shown') && this.host?.isConnected; }
  private mount() {
    if (this.host?.isConnected) return;
    this.host = document.createElement('pagelet-progress');
    this.host.setAttribute('data-pagelet-hint', 'progress');
    this.host.setAttribute('translate', 'no');
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) this.host.addEventListener(type, event => event.stopPropagation());
    const root = this.host.attachShadow({ mode: 'open' });
    const style = document.createElement('style'); style.textContent = STYLE;
    this.chip = document.createElement('div'); this.chip.className = 'chip'; this.chip.setAttribute('role', 'status');
    this.text = document.createElement('span'); this.text.className = 'text';
    this.actions = document.createElement('span'); this.actions.className = 'actions';
    const track = document.createElement('div'); track.className = 'track';
    this.fill = document.createElement('div'); this.fill.className = 'fill'; track.append(this.fill);
    this.chip.append(this.text, this.actions, track);
    root.append(style, this.chip);
    document.documentElement.append(this.host);
  }
  private render(state: PageState) {
    this.mount();
    const { completed, pending, failed } = state;
    const total = completed + pending + failed;
    const failing = pending === 0 && failed > 0;
    this.chip!.dataset.tone = pageTone();
    this.text!.textContent = pending > 0 ? `翻译中 ${completed} / ${total}` : failing ? `${failed} 段失败` : `已翻译 ${completed} 段`;
    this.fill!.style.width = `${total ? Math.round(100 * (pending > 0 ? completed / total : 1)) : 0}%`;
    this.chip!.classList.toggle('failed', failing);
    this.chip!.classList.toggle('interactive', failing);
    if (failing) {
      const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = '重试';
      retry.addEventListener('click', event => { event.preventDefault(); this.retry(); });
      const close = document.createElement('button'); close.type = 'button'; close.className = 'close'; close.textContent = '×'; close.setAttribute('aria-label', '关闭');
      close.addEventListener('click', event => { event.preventDefault(); this.dismissed = true; this.hide(); });
      this.actions!.replaceChildren(retry, close);
    } else this.actions!.replaceChildren();
    this.chip!.classList.add('shown');
  }
}
