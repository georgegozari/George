/* 節日主題：依日期自動換裝（聖誕、跨年、農曆新年、情人節、比賽週）。
   設定存在這台裝置：localStorage 'season' = 'auto' | 'off'；預覽存在 sessionStorage。 */
(() => {
  // 農曆新年（大年初一）
  const LUNAR_NY = { 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03' };
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const md = d => d.slice(5);

  const NAMES = { xmas: '聖誕節', newyear: '跨年', lunar: '農曆新年', valentine: '情人節', contest: '比賽週' };

  function detect(date, contestDate) {
    if (contestDate && date <= contestDate && date >= addDays(contestDate, -7)) return 'contest';
    const y = date.slice(0, 4);
    const ny = LUNAR_NY[y];
    if (ny && date >= addDays(ny, -7) && date <= addDays(ny, 7)) return 'lunar';
    const m = md(date);
    if (m >= '12-01' && m <= '12-26') return 'xmas';
    if (m >= '12-27' || m <= '01-03') return 'newyear';
    if (m >= '02-12' && m <= '02-14') return 'valentine';
    return '';
  }

  const get = (store, k, def) => { try { return store.getItem(k) || def; } catch { return def; } };
  const set = (store, k, v) => { try { v ? store.setItem(k, v) : store.removeItem(k); } catch { } };

  function current(date, contestDate) {
    const preview = get(sessionStorage, 'seasonPreview', '');
    if (preview) return preview === 'none' ? '' : preview;
    if (get(localStorage, 'season', 'auto') === 'off') return '';
    return detect(date, contestDate);
  }

  /* 招呼語 */
  function greeting(key, date, base) {
    const m = md(date);
    if (key === 'xmas') return m === '12-24' ? '平安夜快樂，George 🎄' : m === '12-25' ? '聖誕快樂，George 🎄' : base + ' 🎄';
    if (key === 'newyear') return (m === '12-31' ? '跨年快樂' : '新年快樂') + '，George 🎆';
    if (key === 'lunar') return '新年快樂，George 🧧';
    if (key === 'valentine') return m === '02-14' ? '情人節快樂，George 💝' : base + ' 💝';
    if (key === 'contest') return base + ' 🏆';
    return base;
  }

  /* 比賽倒數卡片的場景加料（畫在 340×170 的 SVG 上） */
  function scene(key, year) {
    if (key === 'xmas') return `
      <path d="M176 128 Q210 114 250 116 T340 110 V117 Q300 112 262 122 T176 134Z" fill="#f6efe3" opacity=".92"/>
      <g transform="translate(304 40) scale(.68)"><path d="M18 0 L34 26 H26 L38 44 H28 L40 62 H-4 L8 44 H-2 L10 26 H2Z" fill="#2f7a55"/><rect x="14" y="62" width="8" height="9" fill="#7a4a24"/>
        <path d="M18 -7l2.4 5 5.4.6-4 3.7 1.1 5.3-4.9-2.8-4.9 2.8 1.1-5.3-4-3.7 5.4-.6z" fill="#f2b84b"/>
        <g fill="#e24b4a"><circle cx="12" cy="22" r="2.4"/><circle cx="26" cy="38" r="2.4"/><circle cx="8" cy="54" r="2.4"/><circle cx="30" cy="56" r="2.4"/></g><g fill="#f2b84b"><circle cx="22" cy="18" r="2"/><circle cx="14" cy="42" r="2"/><circle cx="22" cy="54" r="2"/></g></g>
      <path d="M226 84 q26 -30 52 0 z" fill="#c2412f"/><rect x="221" y="80" width="62" height="8" rx="4" fill="#f6efe3"/><circle cx="270" cy="58" r="5" fill="#f6efe3"/>`;
    if (key === 'newyear') return `
      <g stroke-linecap="round" stroke-width="2">
        <g stroke="#f2b84b" transform="translate(304 30)">${ray(10, 15)}</g>
        <g stroke="#e07a5f" transform="translate(268 16)">${ray(8, 9)}</g>
        <g stroke="#9fd3f5" transform="translate(328 66)">${ray(8, 8)}</g></g>
      <text x="334" y="162" text-anchor="end" font-size="15" font-weight="700" fill="#f2b84b" font-family="Manrope,sans-serif">${year}</text>`;
    if (key === 'lunar') return `
      ${lantern(300, 0, 10)}${lantern(328, 0, 26)}`;
    if (key === 'valentine') return `
      <g fill="#ed93b1">${heart(300, 18, 1)}${heart(276, 44, .6)}${heart(318, 56, .7)}</g>`;
    if (key === 'contest') return `
      <g transform="translate(298 12) scale(.8)"><path d="M0 0h36v12a18 18 0 0 1-36 0z" fill="#f2b84b"/><path d="M0 4h-8a10 10 0 0 0 10 12M36 4h8a10 10 0 0 1-10 12" fill="none" stroke="#f2b84b" stroke-width="3"/><rect x="14" y="30" width="8" height="10" fill="#f2b84b"/><rect x="6" y="40" width="24" height="6" rx="2" fill="#f2b84b"/></g>`;
    return '';
  }
  function ray(n, r) {
    return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return `<path d="M${(Math.cos(a) * r * .35).toFixed(1)} ${(Math.sin(a) * r * .35).toFixed(1)}L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}"/>`; }).join('');
  }
  function lantern(x, y, len) {
    return `<g transform="translate(${x} ${y})"><path d="M0 0v${len}" stroke="#f2b84b" stroke-width="1.5"/><ellipse cx="0" cy="${len + 14}" rx="13" ry="15" fill="#c2412f"/><rect x="-7" y="${len - 1}" width="14" height="4" rx="1.5" fill="#f2b84b"/><rect x="-7" y="${len + 27}" width="14" height="4" rx="1.5" fill="#f2b84b"/><path d="M0 ${len + 31}v8" stroke="#f2b84b" stroke-width="1.5"/></g>`;
  }
  function heart(x, y, s) {
    return `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6C0-2 10-2 10 5 10-2 20-2 20 6 20 13 10 18 10 20 10 18 0 13 0 6z"/>`;
  }

  const LABEL = { xmas: '聖誕快樂 · 比賽倒數', newyear: '新的一年 · 比賽倒數', lunar: '新春快樂 · 比賽倒數', valentine: '比賽倒數', contest: '比賽週，加油！' };

  /* 頁首裝飾＋飄落效果 */
  function decorate(key) {
    const root = document.documentElement;
    if (key) root.setAttribute('data-season', key); else root.removeAttribute('data-season');
    let deco = document.getElementById('seasonDeco');
    if (!deco) { deco = document.createElement('div'); deco.id = 'seasonDeco'; deco.setAttribute('aria-hidden', 'true'); document.body.prepend(deco); }
    let fx = document.getElementById('seasonFx');
    if (!fx) { fx = document.createElement('div'); fx.id = 'seasonFx'; fx.setAttribute('aria-hidden', 'true'); document.body.prepend(fx); }
    deco.innerHTML = decoSvg(key);
    const glyph = { xmas: '❄', newyear: '✦', valentine: '♥', lunar: '✦' }[key];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    fx.innerHTML = glyph && !reduce ? Array.from({ length: key === 'xmas' ? 16 : 10 }, (_, i) =>
      `<i style="left:${(i * 61) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${9 + (i % 5) * 2}s;font-size:${10 + (i % 4) * 4}px">${glyph}</i>`).join('') : '';
  }
  function decoSvg(key) {
    if (key === 'xmas') {
      const bulbs = Array.from({ length: 14 }, (_, i) => { const x = 14 + i * 27, y = 14 + Math.sin(i * 1.1) * 2 + (i % 2 ? 6 : 2); const c = ['#e24b4a', '#f2b84b', '#2f7a55', '#5b8def'][i % 4]; return `<path d="M${x} ${y - 6}v4" stroke="#3b3b3b" stroke-width="1.5"/><ellipse cx="${x}" cy="${y + 3}" rx="4.2" ry="6" fill="${c}"/>`; }).join('');
      return `<svg viewBox="0 0 390 34" preserveAspectRatio="none"><path d="M0 8 Q 30 18 60 9 T 120 9 T 180 9 T 240 9 T 300 9 T 360 9 T 420 9" fill="none" stroke="#2f7a55" stroke-width="2.5"/>${bulbs}</svg>`;
    }
    if (key === 'lunar') return `<svg viewBox="0 0 390 60" preserveAspectRatio="xMaxYMin meet">${lantern(318, 0, 8)}${lantern(354, 0, 18)}</svg>`;
    return '';
  }

  window.Seasons = {
    NAMES, detect, current, greeting, scene, decorate,
    label: key => LABEL[key] || '',
    getMode: () => get(localStorage, 'season', 'auto'),
    setMode: v => set(localStorage, 'season', v === 'off' ? 'off' : ''),
    getPreview: () => get(sessionStorage, 'seasonPreview', ''),
    setPreview: v => set(sessionStorage, 'seasonPreview', v),
  };
})();
