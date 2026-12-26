const root = document.documentElement;
const button = document.querySelector<HTMLButtonElement>('.theme-toggle')!;
const system = matchMedia('(prefers-color-scheme: dark)');
const labels: Record<string, [string, string]> = {
  zh: ['切换至深色主题', '切换至浅色主题'],
  en: ['Switch to dark theme', 'Switch to light theme'],
  ja: ['ダークテーマに切り替え', 'ライトテーマに切り替え'],
};
function isDark() {
  return root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
}
function update() {
  const label = (labels[root.lang] ?? labels.zh)[Number(isDark())];
  button.setAttribute('aria-label', label);
  button.title = label;
}
button.hidden = false;
button.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('kuma-theme', root.dataset.theme); } catch {}
  update();
});
new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['lang', 'data-theme'] });
system.addEventListener('change', update);
update();
