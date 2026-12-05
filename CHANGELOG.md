# Changelog

## 0.2.0 - 2026-12-05

- Removed intrusive hover overlays (per-paragraph action bar and original-text peek card) from web pages. The corner progress pill now adapts to the page's own light/dark background and can be toggled off in settings.
- Stopped `Alt+T` from unexpectedly popping open the toolbar panel on restricted pages or transient errors; it now opens automatically only when API setup or host permission is required.
- Added multi-profile service configuration so you can save and switch between multiple providers, gateways, or local models without losing API keys.
- Reworked settings and popup with a restrained neutral monochrome visual style and matching monochrome extension icon, always-visible API endpoint with live request URL preview, automatic path cleanup, LAN HTTP support (optional API key for local/LAN servers), optional `/models` fetching, safer thinking defaults for custom endpoints, in-place host permission on user click when testing or starting translation, and centralized auto-translate site management.
- Added GitHub Releases update checking (manual check + optional daily background check with non-intrusive badge and release download links) and `updates.xml` generation for CRX auto-updates in the release workflow.
- Rich text translations (on by default, can be turned off in the options page): bilingual translations keep the links, emphasis and inline styles of the original; off gives plain text.
- Fix: on the GitHub dashboard, the object of a feed heading ("a repository") was translated twice; translations no longer show long gaps from source indentation.
- Fix: pages left open while the extension is reloaded no longer log errors.

## 0.1.2 - 2026-11-08

- X long-form articles are translated: the title and body paragraphs, not just regular posts.

## 0.1.1 - 2026-11-07

- Translation now starts from the top of the screen. Hidden screen-reader text placed far off the page (such as Wikipedia's "Jump up to:" in references) made distant paragraphs look visible, so they were sent first and the visible ones started in the middle.

## 0.1.0 - 2026-11-07

First public release.

- Whole-page reading translation: bilingual or translation-only, keeps your reading position, translates ahead as you scroll, skips text already in the target language, per-paragraph original / retranslate, in-place retry, "always translate this site", Alt+T.
- API format: OpenAI-compatible (Chat Completions) or Anthropic-compatible (Messages).
- Model ID is configurable.
- Thinking strength: default, off, low, medium, high.
- Built-in provider presets, or a custom base URL.
- After an extension update, translating an already translated page asks for a refresh instead of adding a second translation.
- New icon.
