/* 今日：手機主畫面。依時段自動切換模式（晨間 / 訓練 / 準備 / 診間 / 晚間）。 */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { dash: null, demo: false, user: null, tab: 'today', modeOverride: null, prefs: null, accounts: null, loading: false };

  /* ---------- 台灣時間 ---------- */
  function tpe() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
  }
  const toMin = hm => { const [h, m] = String(hm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

  /* ---------- 模式 ---------- */
  const MODES = {
    morning: '晨間簡報', training: '訓練模式', prep: '準備模式', clinic: '診間模式', evening: '晚間回顧', off: '休假日',
  };
  function autoMode(d) {
    const m = tpe().minutes;
    const shift = d?.shift;
    if (m < 8 * 60) return 'morning';
    if (m < 9 * 60 + 45 && d?.training && !d.training.rest) return 'training';
    if (shift?.start) {
      if (m < toMin(shift.start)) return 'prep';
      if (m < toMin(shift.end || '20:00')) return 'clinic';
      return 'evening';
    }
    return m >= 19 * 60 ? 'evening' : 'off';
  }
  const mode = () => S.modeOverride || autoMode(S.dash);

  /* ---------- API ---------- */
  let auth = null;
  async function api(path, opts = {}) {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(path, {
      ...opts,
      headers: { Authorization: 'Bearer ' + token, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || res.statusText);
    return j;
  }

  async function load(refresh = false) {
    if (S.loading) return;
    S.loading = true;
    $('#refreshBtn').classList.add('spin');
    try {
      if (S.demo) S.dash = window.demoDashboard(tpe().date);
      else S.dash = await api('/api/today' + (refresh ? '?refresh=1' : ''));
      try { localStorage.setItem('dash', JSON.stringify(S.dash)); } catch { }
      showBanner('');
    } catch (e) {
      showBanner('更新失敗：' + e.message + (S.dash ? '（顯示上次的資料）' : ''));
    } finally {
      S.loading = false;
      $('#refreshBtn').classList.remove('spin');
      render();
    }
  }

  /* 重新整理全部：今天的資料＋目前分頁（行事曆、待辦） */
  async function refreshAll() {
    const jobs = [load(true)];
    if (S.tab === 'calendar') jobs.push(loadCalendar(true));
    if (S.tab === 'todo') jobs.push(loadTodos(true));
    await Promise.all(jobs.map(j => j.catch(() => {})));
  }

  /* 往下拉重新整理：main 捲到最上面時往下拉，超過門檻放開就更新 */
  (function pullToRefresh() {
    const main = document.getElementById('main');
    if (!main) return;
    const ind = document.createElement('div');
    ind.id = 'ptr'; ind.setAttribute('aria-hidden', 'true');
    ind.innerHTML = '<span class="ptr-ic">↓</span><span class="ptr-t">往下拉更新</span>';
    main.parentNode.insertBefore(ind, main);
    const TH = 70, MAX = 110;
    let y0 = null, dy = 0, busy = false;
    const set = (h, label, cls) => {
      ind.style.height = h + 'px';
      ind.className = cls || '';
      ind.querySelector('.ptr-t').textContent = label;
      ind.querySelector('.ptr-ic').style.transform = `rotate(${h >= TH ? 180 : 0}deg)`;
    };
    main.addEventListener('touchstart', e => {
      if (busy || main.scrollTop > 0 || !document.getElementById('sheet')?.hidden) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    main.addEventListener('touchmove', e => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0 || main.scrollTop > 0) { if (dy < 0) y0 = null; set(0, ''); return; }
      if (e.cancelable) e.preventDefault();
      const h = Math.min(MAX, dy * 0.5);
      set(h, h >= TH ? '放開更新' : '往下拉更新', 'pulling');
    }, { passive: false });
    const end = async () => {
      if (y0 == null) return;
      y0 = null;
      if (Math.min(MAX, dy * 0.5) < TH) { set(0, '', ''); return; }
      busy = true;
      set(48, '更新中…', 'busy'); ind.querySelector('.ptr-ic').textContent = '↻';
      try { await Promise.all([refreshAll(), new Promise(r => setTimeout(r, 600))]); } finally { busy = false; set(0, '', ''); ind.querySelector('.ptr-ic').textContent = '↓'; }
    };
    main.addEventListener('touchend', end);
    main.addEventListener('touchcancel', () => { y0 = null; set(0, '', ''); });
  })();

  let bannerTimer = null;
  function showBanner(text, kind = '') {
    const b = $('#banner'); b.hidden = !text; b.textContent = text; b.className = 'banner' + (kind ? ' ' + kind : '');
    clearTimeout(bannerTimer);
    if (text && kind === 'ok') bannerTimer = setTimeout(() => { b.hidden = true; }, 6000);
  }

  /* ---------- 小元件 ---------- */
  const fmt = (n, d = 0) => n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (n, d = 0) => n == null ? '—' : (n > 0 ? '+' : '') + fmt(n, d);
  const cls = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  /* 插畫小圖示（每張卡片標題左邊一個） */
  const ICONS = {
    sun: '<circle cx="15" cy="15" r="6" fill="#f2b84b"/><g stroke="#f2b84b" stroke-width="2.2" stroke-linecap="round"><path d="M15 3v3M15 24v3M3 15h3M24 15h3M6.5 6.5l2 2M21.5 21.5l2 2M6.5 23.5l2-2M21.5 8.5l2-2"/></g>',
    calendar: '<rect x="4" y="6" width="22" height="20" rx="4" fill="#fffaf1" stroke="#1d2a42" stroke-width="1.8"/><path d="M4 12h22" stroke="#1d2a42" stroke-width="1.8"/><path d="M10 4v4M20 4v4" stroke="#1d2a42" stroke-width="1.8" stroke-linecap="round"/><circle cx="11" cy="18" r="2" fill="#e07a5f"/><circle cx="18" cy="18" r="2" fill="#f2b84b"/>',
    bag: '<rect x="4" y="9" width="22" height="16" rx="4" fill="#e7f0ea" stroke="#2f7a55" stroke-width="1.8"/><path d="M11 9V6.5A1.5 1.5 0 0 1 12.5 5h5A1.5 1.5 0 0 1 19 6.5V9" fill="none" stroke="#2f7a55" stroke-width="1.8"/><path d="M15 13v8M11 17h8" stroke="#2f7a55" stroke-width="2.2" stroke-linecap="round"/>',
    bowl: '<path d="M3 14h24a12 12 0 0 1-24 0z" fill="#fdf0d8" stroke="#b8862f" stroke-width="1.8"/><circle cx="10" cy="12" r="3" fill="#7fb069"/><circle cx="16" cy="11" r="3.4" fill="#f2b84b"/><circle cx="21" cy="12.5" r="2.6" fill="#e07a5f"/>',
    chopsticks: '<path d="M4 15h22l-2.5 9H6.5z" fill="#fbe3c6" stroke="#b8862f" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 11l15-6M11 12l14-4" stroke="#8a5a12" stroke-width="1.6" stroke-linecap="round"/>',
    dumbbell: '<rect x="9" y="13" width="12" height="4" rx="2" fill="#1d2a42"/><rect x="4" y="8" width="5" height="14" rx="2" fill="#1d2a42"/><rect x="21" y="8" width="5" height="14" rx="2" fill="#1d2a42"/><rect x="1.5" y="11" width="2.5" height="8" rx="1" fill="#1d2a42"/><rect x="26" y="11" width="2.5" height="8" rx="1" fill="#1d2a42"/>',
    scale: '<rect x="5" y="6" width="20" height="20" rx="5" fill="#eef1f6" stroke="#1d2a42" stroke-width="1.8"/><path d="M10 13a5 5 0 0 1 10 0" fill="none" stroke="#1d2a42" stroke-width="1.8"/><path d="M15 13l2.5-3" stroke="#c2412f" stroke-width="2" stroke-linecap="round"/>',
    mail: '<rect x="4" y="7" width="22" height="16" rx="3" fill="#fffaf1" stroke="#1d2a42" stroke-width="1.8"/><path d="M4.5 8.5 15 16l10.5-7.5" fill="none" stroke="#1d2a42" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="7" r="4" fill="#e07a5f"/>',
    chart: '<rect x="3" y="5" width="24" height="20" rx="4" fill="#fffaf1" stroke="#1d2a42" stroke-width="1.8"/><path d="M7 20c3-1 4-6 7-5s3 3 6-2 3-4 4-5" fill="none" stroke="#c2412f" stroke-width="2.2" stroke-linecap="round"/>',
    news: '<rect x="4" y="6" width="20" height="19" rx="3" fill="#fffaf1" stroke="#1d2a42" stroke-width="1.8"/><path d="M24 11h3v11a3 3 0 0 1-3 3" fill="none" stroke="#1d2a42" stroke-width="1.8"/><rect x="8" y="10" width="7" height="6" rx="1" fill="#f2b84b"/><path d="M17 11h3M17 15h3M8 20h12" stroke="#1d2a42" stroke-width="1.6" stroke-linecap="round"/>',
    check: '<rect x="4" y="4" width="22" height="22" rx="6" fill="#e7f0ea" stroke="#2f7a55" stroke-width="1.8"/><path d="M9.5 15.5l4 4 7.5-9" fill="none" stroke="#2f7a55" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    gear: '<circle cx="15" cy="15" r="9" fill="#eef1f6" stroke="#1d2a42" stroke-width="1.8" stroke-dasharray="4 2.4"/><circle cx="15" cy="15" r="3.5" fill="#f2b84b"/>',
  };
  const ICON_FOR = [['今天的重點', 'sun'], ['今日行程', 'calendar'], ['診間', 'bag'], ['今日 macros', 'bowl'], ['今日訓練', 'dumbbell'],
    ['體重', 'scale'], ['今日餐次', 'chopsticks'], ['餐次', 'chopsticks'], ['需要你處理', 'mail'], ['看看就好', 'mail'], ['Gmail', 'mail'],
    ['市場', 'chart'], ['價格警示', 'chart'], ['重點新聞', 'news'], ['新聞', 'news'], ['FatSecret', 'bowl'], ['LINE', 'mail'], ['外觀', 'sun'], ['今天要做', 'check'], ['待辦', 'check']];
  const ico = title => { const hit = ICON_FOR.find(([k]) => title.startsWith(k)); return `<svg class="ico" viewBox="0 0 30 30" aria-hidden="true">${ICONS[hit ? hit[1] : 'gear']}</svg>`; };
  const card = (title, body, { more = '', tag = '', extra = '', iconFor = '' } = {}) =>
    `<section class="card ${extra}"><h2>${ico(iconFor || title)}<span class="ttl">${title}</span>${tag ? `<span class="tag">${tag}</span>` : ''}${more ? `<span class="more">${more}</span>` : ''}</h2>${body}</section>`;

  /* 手繪感的線：在直線上加一點起伏 */
  const wobble = (x1, x2, y, seed = 1) => {
    const n = Math.max(2, Math.round((x2 - x1) / 40));
    let d = `M${x1} ${y}`;
    for (let i = 1; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, cx = x - (x2 - x1) / n / 2;
      d += ` Q${cx.toFixed(1)} ${(y + Math.sin(i * 2.3 + seed) * 1.2).toFixed(1)} ${x.toFixed(1)} ${y}`;
    }
    return d;
  };
  /* 平滑曲線（Catmull-Rom 轉貝茲） */
  const smooth = pts => pts.reduce((d, p, i, a) => {
    if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const p0 = a[i - 2] || a[i - 1], p1 = a[i - 1], p2 = p, p3 = a[i + 1] || p;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    return d + ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }, '');
  const demoTag = key => (S.dash?.sources?.[key] === 'demo' || S.dash?.sources?.[key] === 'partial') ? '示範' : '';

  function nowLine() { return tpe().minutes; }

  /* ---------- 各區塊 ---------- */
  function contestCard(d) {
    const c = d.contest;
    // 插畫場景：夜空、星星、山丘，太陽從啞鈴地平線升起（同 App 圖示）
    const scene = `<svg class="scene" viewBox="0 0 340 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="340" height="170" fill="#1d2a42"/>
      <g fill="#f7e7c4" opacity=".75"><circle cx="34" cy="22" r="1.6"/><circle cx="88" cy="44" r="1.1"/><circle cx="300" cy="20" r="1.6"/><circle cx="262" cy="52" r="1.1"/><circle cx="170" cy="14" r="1.2"/><circle cx="214" cy="30" r="1"/></g>
      <circle cx="252" cy="118" r="40" fill="#f2b84b"/>
      <g stroke="#f2b84b" stroke-width="5" stroke-linecap="round"><path d="M252 54v13M224 76l-8-9M280 76l8-9"/></g>
      <path d="M0 126 Q70 104 140 120 T340 112 V170 H0Z" fill="#2c3d5c"/>
      <path d="M0 142 Q96 126 190 140 T340 134 V170 H0Z" fill="#3b5078"/>
      <g fill="#f6efe3"><rect x="198" y="114" width="108" height="8" rx="4"/><rect x="184" y="102" width="12" height="32" rx="4"/><rect x="308" y="102" width="12" height="32" rx="4"/><rect x="173" y="108" width="9" height="20" rx="3"/><rect x="322" y="108" width="9" height="20" rx="3"/></g>
      ${window.Seasons ? Seasons.scene(season(), Number(tpe().date.slice(0, 4)) + (tpe().date.slice(5) >= '12-27' ? 1 : 0)) : ''}
    </svg>`;
    return `<section class="card hero">${scene}
      <div class="hero-text"><div class="label">${esc(c.name)} ${esc((window.Seasons && Seasons.label(season())) || '比賽倒數')}</div><div class="big">${c.daysLeft}<small>天</small></div>
      <div class="d">${c.weeks} 週 ${c.days} 天 · ${c.date.replace(/-/g, '/')}</div></div>
    </section>`;
  }

  function briefCard(d) {
    const text = d.briefText ? d.briefText.split('\n\n')[0] : '';
    if (!text) return '';
    return card('今天的重點', `<div class="brief"><p>${esc(text)}</p></div>`, { tag: d.demo ? '示範' : '' });
  }

  function timelineCard(d, { compact = false } = {}) {
    const now = nowLine();
    // 行事曆行程＋今天的客人預約（clinic-system），依時間排序
    const items = d.events.map(e => ({ t: e.start, end: e.end, title: e.title, sub: e.source === 'shift' ? '' : e.location || '' }))
      .concat((d.appointments || []).map(a => ({ t: a.start, end: a.end, title: `${a.customer}${a.service ? ' · ' + a.service : ''}`, sub: a.location && !String(d.shift?.location || '').includes(a.location) ? a.location : '', appt: true })))
      .sort((a, b) => (a.t ? toMin(a.t) : -1) - (b.t ? toMin(b.t) : -1));
    if (!items.length) return card('今日行程', '<div class="empty">今天沒有行程</div>', { tag: demoTag('calendar') });
    const rows = items.map(i => {
      const past = i.end && toMin(i.end) < now && d.date === tpe().date;
      return `<div class="row" style="${past ? 'opacity:.45' : ''}"><span class="t">${esc(i.t || '整天')}</span><span class="grow"><div class="ellipsis">${i.appt ? '<span class="appt-badge">預約</span>' : ''}${esc(i.title)}</div>${i.sub && !compact ? `<div class="muted">${esc(i.sub)}</div>` : ''}</span><span class="r muted num">${esc(i.end || '')}</span></div>`;
    }).join('');
    return card('今日行程', rows, { tag: demoTag('calendar') });
  }

  function clinicCard(d) {
    const now = nowLine();
    const appts = d.appointments || [];
    if (!d.shift && !appts.length) return '';
    const done = appts.filter(a => toMin(a.end || a.start) <= now).length;
    const next = appts.find(a => toMin(a.end || a.start) > now);
    const later = appts.filter(a => a !== next && toMin(a.start) > now);
    const meal = (d.meals || []).find(m => toMin(m.at) >= now - 10);
    let html = '';
    if (next) html += `<div class="next"><div class="muted">${toMin(next.start) <= now ? '進行中' : '下一位'} · ${esc(next.start)}</div><div class="who">${esc(next.customer)}</div><div class="sub">${esc(next.service)}</div></div>`;
    else html += `<div class="next"><div class="who">今天的病人都看完了</div></div>`;
    if (meal && d.shift && toMin(meal.at) < toMin(d.shift.end)) html += `<div class="callout"><b>${esc(meal.name)} · ${esc(meal.at)}</b>${meal.note ? `<div>${esc(meal.note)}</div>` : ''}</div>`;
    if (later.length) html += later.map(a => `<div class="row"><span class="t">${esc(a.start)}</span><span class="grow ellipsis">${esc(a.customer)}</span><span class="r sub">${esc(a.service)}</span></div>`).join('');
    return card('診間', html, { more: `已看 ${done} / ${appts.length}`, tag: demoTag('clinic') });
  }

  function macrosCard(d) {
    const n = d.nutrition, t = d.training?.targets || {};
    if (!n) return '';
    // 色鉛筆感的進度條：蛋白質珊瑚、碳水金、脂肪綠
    const bar = (label, got, goal, color, seed) => {
      const pct = goal ? Math.min(1, got / goal) : 0;
      const end = 4 + Math.max(0, 292 * pct);
      return `<div class="bar"><div class="lbl"><span>${label}${goal && got >= goal ? ' ✓' : ''}</span><span class="num">${fmt(got)}<small> / ${goal ? fmt(goal) : '—'} g</small></span></div>
        <svg class="pencil" viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true"><path d="${wobble(4, 296, 7, seed + 3)}" stroke="var(--track)" stroke-width="10" stroke-linecap="round" fill="none"/>${pct > 0 ? `<path d="${wobble(4, end, 7, seed)}" stroke="${color}" stroke-width="10" stroke-linecap="round" fill="none"/>` : ''}</svg></div>`;
    };
    const now = nowLine();
    const nextMeal = (d.meals || []).find(m => toMin(m.at) >= now - 10);
    const dt = d.training?.dayType;
    return card('今日 macros' + (dt ? ` <span class="tag" style="color:var(--gold)">${esc(dt)}</span>` : ''), `<div class="bars">${bar('蛋白質', n.protein, t.protein, '#e07a5f', 1)}${bar('碳水', n.carbs, t.carbs, '#f2b84b', 2)}${bar('脂肪', n.fat, t.fat, '#7fb069', 3)}</div>
      <div class="muted" style="margin-top:8px">${fmt(n.kcal)} kcal · 已記錄 ${n.meals} 餐${nextMeal ? ` · 下一餐 ${esc(nextMeal.at)} ${esc(nextMeal.name)}` : ''}</div>`, { more: '<a href="fatsecret://">FatSecret</a>', tag: demoTag('nutrition') });
  }

  function trainingCard(d, full = false) {
    const t = d.training;
    if (!t) return '';
    if (t.rest) return card('今日訓練', '<div class="sub">今天休息日 💤</div>', { tag: demoTag('training') });
    if (!t.items?.length) return card('今日訓練', `<div class="sub">${esc(t.focus || '今天沒有排課')}</div>`, { tag: demoTag('training') });
    // 今天頁只列還沒練完的；備賽頁全部列出，練完的打勾
    const doneN = t.items.filter(i => i.done).length, total = t.items.length;
    const left = t.items.filter(i => !i.done);
    if (!full && total && !left.length) return card('今日訓練' + (t.focus ? ` · ${esc(t.focus)}` : ''), `<div class="sub" style="font-size:17px">今天練完了 💪 <span class="num">${total} / ${total}</span></div>`, { tag: demoTag('training') });
    const shown = full ? t.items : left.slice(0, 4);
    const list = shown.map(i =>
      `<div class="ex ${i.done ? 'done' : ''}"><span class="n">${i.done ? '✓ ' : ''}${esc(i.name)}</span><span class="num sub">${esc(i.sets)} × ${esc(i.reps)}${i.weight ? ` · ${esc(i.weight)}kg` : ''}</span>${i.doneSets && !i.done ? `<span class="last prog">已做 ${i.doneSets} / ${esc(i.sets)} 組</span>` : ''}${i.last ? `<span class="last">上次 ${esc(i.last)}</span>` : ''}</div>`).join('');
    const progress = doneN ? `<div class="prog-line">已完成 ${doneN} / ${total} 項${full ? '' : '，下面是還沒練的'}</div>` : '';
    const extra = (t.cardio ? `<div class="muted" style="margin-top:8px">有氧：${esc(t.cardio)}</div>` : '') +
      (t.coachNote ? `<div class="callout" style="margin:10px 0 0">教練：${esc(t.coachNote)}</div>` : '');
    return card('今日訓練' + (t.focus ? ` · ${esc(t.focus)}` : ''), progress + list + extra,
      { more: !full && left.length > 4 ? `<a href="#prep">還有 ${left.length - 4} 項</a>` : '<a href="https://healthbank.pages.dev/">健康銀行</a>', tag: demoTag('training') });
  }

  function tomorrowTrainingCard(d) {
    const t = d.trainingTomorrow;
    if (!t) return '';
    if (t.rest) return card('明天訓練', '<div class="sub">明天休息日，好好恢復 💤</div>', { iconFor: '今日訓練' });
    if (!t.items?.length) return '';
    const list = t.items.slice(0, 5).map(i => `<div class="ex"><span class="n">${esc(i.name)}</span><span class="num sub">${esc(i.sets)} × ${esc(i.reps)}${i.weight ? ` · ${esc(i.weight)}kg` : ''}</span>${i.last ? `<span class="last">上次 ${esc(i.last)}</span>` : ''}</div>`).join('');
    return card('明天訓練' + (t.dayType ? ` <span class="tag" style="color:var(--gold)">${esc(t.dayType)}</span>` : ''), list +
      (t.items.length > 5 ? `<div class="muted" style="margin-top:6px">還有 ${t.items.length - 5} 個動作</div>` : '') +
      (t.coachNote ? `<div class="callout" style="margin:10px 0 0">教練：${esc(t.coachNote)}</div>` : ''), { iconFor: '今日訓練' });
  }

  function weightCard(d) {
    const w = d.training?.weightTrend || [];
    if (w.length < 2) return '';
    const vals = w.map(x => x.kg), min = Math.min(...vals) - .3, max = Math.max(...vals) + .3;
    const W = 300, H = 70, pad = 6;
    const pts = w.map((x, i) => [pad + i / (w.length - 1) * (W - pad * 2), pad + (1 - (x.kg - min) / (max - min)) * (H - pad * 2)]);
    const last = vals[vals.length - 1], first = vals[0];
    const a = pts[0], b = pts[pts.length - 1];
    return card('體重趨勢', `<div style="display:flex;align-items:baseline;gap:8px"><span class="num" style="font-size:36px;font-weight:700;letter-spacing:-.02em">${last}</span><span class="sub">kg</span><span class="num ${last <= first ? 'down' : 'up'}" style="margin-left:auto">${signed(last - first, 1)} kg / ${w.length} 天</span></div>
      <svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${pad} ${H - 2}H${W - pad}" stroke="var(--line-2)" stroke-width="1.5" stroke-dasharray="4 5"/><path d="${smooth(pts)}" fill="none" stroke="var(--ink)" stroke-width="2.8" stroke-linecap="round"/><circle cx="${a[0]}" cy="${a[1]}" r="4" fill="#f2b84b"/><circle cx="${b[0]}" cy="${b[1]}" r="4.5" fill="#f2b84b" stroke="var(--card)" stroke-width="2"/></svg>`, { tag: demoTag('training') });
  }

  // 試算表的項目名稱很長：括號裡的單位（U、條、瓶）拿出來，說明文字拿掉，一長串品項只留第一個
  const TX_SHORT = [[/^鳳凰.*無雙.*臉/, '鳳凰無雙 臉身'], [/^鳳凰.*無雙.*眼/, '鳳凰無雙 眼周'], [/^腋下.*除毛/, '腋下鬍子除毛'],
    [/^大小腿.*除毛/, '大面積除毛'], [/^私密處/, '私密處除毛'], [/^上下手除毛/, '手部除毛'], [/^Vital/i, 'Vital 系列'], [/^Volux/i, 'Volux 星球針']];
  function txName(raw) {
    const short = TX_SHORT.find(([re]) => re.test(String(raw).trim()));
    if (short) { const u = String(raw).match(/[（(]\s*(U|條|瓶|發|支)\s*[)）]/i); return { name: short[1], unit: u ? u[1] : '' }; }
    let name = String(raw).replace(/\s+/g, ' ').trim(), unit = '';
    name = name.replace(/\s*[（(]([^()（）]*)[)）]\s*/g, (_, inner) => { if (!unit && /^(U|條|瓶|發|支|cc|ml)$/i.test(inner.trim())) unit = inner.trim(); return ' '; }).trim();
    const parts = name.split(/\s*[,，、]\s*/).filter(Boolean);
    const hair = /除毛$/.test(name);
    if (parts.length > 2) name = parts[0] + (hair ? '等 除毛' : ' 等');
    else if (hair) name = name.replace(/\s+/g, '・').replace(/・除毛$/, ' 除毛');
    return { name, unit };
  }

  function clinicLogCard(d) {
    const L = d.clinicLog;
    if (!L || (!d.shift && !L.items?.length)) return '';
    const open = `<a class="btn small primary" href="${esc(L.url)}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block">打開診所填報 ↗</a>`;
    const q = n => fmt(n, n % 1 ? 1 : 0);
    const body = L.missing ? `<div class="sub">試算表還沒有「${esc(L.sheet)}」工作表</div>`
      : L.items.length ? `<div class="tx-grid">${L.items.map(i => { const n = txName(i.name); return `<div class="tx" title="${esc(i.name)}"><span class="tx-n">${esc(n.name)}</span><span class="tx-q num">${q(i.qty)}${n.unit ? `<small>${esc(n.unit)}</small>` : ''}</span></div>`; }).join('')}</div>` +
        `<div class="row" style="margin-top:10px"><span class="grow">今日 Total${L.hours ? ` · ${q(L.hours)} 小時` : ''}</span><span class="num" style="font-weight:700;font-size:19px">$${fmt(L.total)}</span></div>` +
        (L.note ? `<div class="muted" style="margin-top:4px">備註：${esc(L.note)}</div>` : '')
      : '<div class="sub">今天還沒填。上診時記得記錄施打的療程。</div>';
    const month = L.monthTotal ? `<div class="muted" style="margin-top:6px">本月累計 $${fmt(L.monthTotal)} · ${L.days} 天</div>` : '';
    return card('診所填報', body + month + `<div class="btn-row">${open}</div>`, { iconFor: '診間' });
  }

  function upcomingApptsCard(d) {
    const list = d.upcomingAppts || [];
    if (!list.length) return '';
    let last = '';
    const rows = list.slice(0, 8).map(a => {
      const head = a.date !== last ? `<div class="cal-day">${dayLabel(a.date)}</div>` : '';
      last = a.date;
      return head + `<div class="row"><span class="t">${esc(a.start)}</span><span class="grow"><div>${esc(a.customer)}${a.service ? ' · ' + esc(a.service) : ''}</div>${a.location ? `<div class="muted">${esc(a.location)}</div>` : ''}</span>${navChip(a.location)}</div>`;
    }).join('');
    return card(`接下來的預約 <span class="num" style="color:var(--gold)">${list.length}</span>`, rows,
      { iconFor: '診間', more: '<a href="#calendar">行事曆</a>', tag: demoTag('clinic') });
  }

  function mealsCard(d) {
    const now = nowLine();
    const rows = (d.meals || []).map(m => {
      const past = toMin(m.at) + 30 < now;
      return `<div class="row" style="${past ? 'opacity:.45' : ''}"><span class="t">${esc(m.at)}</span><span class="grow">${esc(m.name)}${m.note ? `<div class="muted">${esc(m.note)}</div>` : ''}</span>${m.at !== m.time ? `<span class="r muted">原 ${esc(m.time)}</span>` : ''}</div>`;
    }).join('');
    return card('今日餐次', rows, { more: '<a href="#settings">調整</a>' });
  }

  function mailItems(list) {
    return list.map(m => `<div class="mail-item ${m.urgent ? 'urgent' : ''}" data-id="${esc(m.id)}">
      <button class="body" data-mail="${esc(m.id)}"><div class="from ellipsis">${esc(m.from)} · <span class="muted">${esc(m.account)}</span></div><div>${esc(m.summary)}</div></button>
      <button class="done-btn" data-done="${esc(m.id)}" aria-label="標成已處理">✓</button></div>`).join('');
  }

  function mailCard(d, { onlyAction = true, limit = 4 } = {}) {
    const action = d.mail.filter(m => m.category === 'action');
    const list = onlyAction ? action : d.mail;
    if (!list.length) return card('需要你處理', '<div class="sub">沒有待處理的信 🎉</div>', { tag: demoTag('mail') });
    return card(`需要你處理 <span class="num" style="color:var(--bad)">${action.length}</span>`, mailItems(list.slice(0, limit)),
      { more: list.length > limit ? `<a href="#mail">全部 ${list.length} 封</a>` : '', tag: demoTag('mail') });
  }

  const secOpen = () => { try { return JSON.parse(localStorage.getItem('secOpen') || '[]'); } catch { return []; } };
  function toggleSec(k) { const o = secOpen(); const n = o.includes(k) ? o.filter(x => x !== k) : [...o, k]; try { localStorage.setItem('secOpen', JSON.stringify(n)); } catch { } }

  function marketCard(d, full = false) {
    const p = d.positions, pf = d.portfolio || {};
    const chips = (p.indices || []).slice(0, full ? 9 : 3).map(i => {
      const n = i.changePct ?? i.change ?? 0;
      const chg = i.changePct != null ? signed(i.changePct, 2) + '%' : i.change != null ? signed(i.change) : '';
      return `<div class="chip"><div class="k">${esc(i.name)}</div><div class="v ${chg ? cls(n) : ''}">${fmt(i.price, i.price < 1000 ? 2 : 0)}</div>${chg ? `<div class="c num ${cls(n)}">${chg}</div>` : ''}</div>`;
    }).join('');
    const idxTable = () => {
      const groups = [['台灣', (p.indices || []).filter(i => /加權|台指/.test(i.name))], ['美國', (p.indices || []).filter(i => !/加權|台指/.test(i.name))]];
      return '<div class="idx-tbl">' + groups.filter(g => g[1].length).map(([label, list]) => `<div class="idx-g">${label}</div>` + list.map(i => {
        const n = i.changePct ?? i.change ?? null;
        const chg = i.changePct != null ? signed(i.changePct, 2) + '%' : i.change != null ? signed(i.change) : '—';
        const [name, note] = String(i.name).split(/[（(]/);
        return `<div class="idx-r"><span class="idx-n">${esc(name)}${note ? `<small>${esc(note.replace(/[)）]/, ''))}</small>` : ''}</span><span class="idx-p num">${fmt(i.price, i.price < 1000 ? 2 : 0)}</span><span class="idx-c num ${n == null ? 'flat' : cls(n)}">${chg}</span></div>`;
      }).join('')).join('') + '</div>';
    };
    const pl = full ? '' : `<div class="chips" style="margin-top:8px">
      <div class="chip"><div class="k">台股今日</div><div class="v ${cls(pf.twDayPL)}">${signed(pf.twDayPL)}</div></div>
      <div class="chip"><div class="k">期貨今日</div><div class="v ${cls(pf.futDayPL)}">${signed(pf.futDayPL)}</div></div>
      <div class="chip"><div class="k">美股（USD）</div><div class="v ${cls(pf.usDayPL)}">${signed(pf.usDayPL, 0)}</div></div></div>`;
    let rows = '';
    if (full) {
      // 每一區可以收合：預設收起來，只顯示檔數、今日損益、未實現損益
      const sect = (title, list, opt = {}) => {
        if (!list.length) return '';
        const key = opt.key, open = secOpen().includes(key);
        const mult = r => r.mult || 1;
        const hasRef = list.some(r => r.price && r.ref);
        const day = hasRef ? list.reduce((a, r) => a + (r.price && r.ref ? (r.price - r.ref) * r.qty * mult(r) : 0), 0) : null;
        const unreal = list.reduce((a, r) => a + (r.price ? (r.price - r.cost) * r.qty * mult(r) : 0), 0);
        const head = `<button class="sec-head" data-sec="${key}" aria-expanded="${open}"><span class="sec-t">${title} <span class="muted">${list.length} ${opt.count || '檔'}</span></span>
          <span class="sec-v num ${day == null ? 'flat' : cls(day)}">${day == null ? '—' : signed(day)}</span><span class="sec-v num ${cls(unreal)}">${signed(unreal)}</span><span class="sec-arrow" aria-hidden="true"></span></button>`;
        return head + (open ? sectRows(list, opt) : '');
      };
      const sectRows = (list, opt) => list.map(r => {
        const chg = r.price && r.ref ? (r.price / r.ref - 1) * 100 : null;
        const upl = r.price ? (r.price - r.cost) * r.qty * (r.mult || 1) : null;
        return `<div class="row"><span class="grow"><div>${esc(r.name)} <span class="muted num">${esc(r.code)}</span></div><div class="muted num">${fmt(r.qty)}${opt.unit || ''} · 成本 ${fmt(r.cost, opt.d ?? 1)}</div></span>
          <span class="r"><div class="num" style="font-size:18px;font-weight:700">${fmt(r.price, opt.d ?? 2)}</div><div class="num ${cls(chg)}" style="font-size:14px;font-weight:600">${chg == null ? '' : signed(chg, 2) + '%'}${upl != null ? ` · ${signed(upl)}` : ''}</div></span></div>`;
      }).join('');
      rows = '<div class="secs"><div class="sec-cols"><span></span><span>今日</span><span>未實現</span><span></span></div>' + sect('台股現股', p.tw, { unit: ' 股', key: 'tw' }) + sect('期貨', p.futures, { unit: ' 口', d: 0, key: 'fut', count: '口' }) + sect('美股', p.us, { unit: ' 股', key: 'us' }) + '</div>';
      if (p.errors?.length) rows += `<div class="callout" style="margin-top:10px">${p.errors.map(esc).join('<br>')}</div>`;
    } else if (pf.movers?.length) {
      rows = '<div style="margin-top:8px">' + pf.movers.slice(0, 3).map(m => `<div class="row"><span class="grow">${esc(m.name)}</span><span class="r num ${cls(m.pct)}">${signed(m.pct, 2)}%</span></div>`).join('') + '</div>';
    }
    return card('市場', (full ? idxTable() : chips ? `<div class="chips">${chips}</div>` : '') + pl + rows,
      { more: full ? '<a href="https://georgegozari.github.io/my-positions-app/">我的部位</a>' : '<a href="#market">持股</a>', tag: demoTag('positions') });
  }

  function newsCard(d, limit = 4) {
    if (!d.news?.length) return '';
    const items = d.news.slice(0, limit).map(n => `<a class="news-item" ${n.url ? `href="${esc(n.url)}" target="_blank" rel="noopener"` : ''}>
      <div class="title"><span class="badge-topic ${n.topic}">${n.topic === 'aesthetic' ? '醫美' : '投資'}</span>${esc(n.title)}</div>
      <div class="sub">${esc(n.summary)}</div>${n.why ? `<div class="muted">↳ ${esc(n.why)}${n.source ? ' · ' + esc(n.source) : ''}</div>` : ''}</a>`).join('');
    return card('重點新聞', items, { more: d.news.length > limit ? `<a href="#market">全部 ${d.news.length} 則</a>` : '', tag: demoTag('news') });
  }

  /* ---------- 日期小工具 ---------- */
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const WD = '日一二三四五六';
  const wdOf = d => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
  const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  const dayLabel = d => { const t = tpe().date; return d === t ? '今天' : d === addDays(t, 1) ? '明天' : d === addDays(t, -1) ? '昨天' : `${md(d)}（${wdOf(d)}）`; };

  /* ---------- 行事曆（列表／月曆） ---------- */
  const CAL_DAYS = 31;
  const getCalView = () => { try { return localStorage.getItem('calView') || 'list'; } catch { return 'list'; } };
  const monthOf = d => d.slice(0, 7);
  const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + n, 1)); return t.toISOString().slice(0, 7); };
  /* 月曆格子：從該月 1 號所在那週的週日開始，共 6 週 */
  const gridRange = m => { const first = m + '-01'; const start = addDays(first, -new Date(first + 'T00:00:00Z').getUTCDay()); return [start, addDays(start, 41)]; };
  const listRange = () => { const f = tpe().date; return [f, addDays(f, CAL_DAYS - 1)]; };

  function calState() {
    if (!S.cal) { const t = tpe().date; S.cal = { view: getCalView(), month: monthOf(t), sel: t, events: [], ranges: [] }; }
    return S.cal;
  }
  const covered = (from, to) => S.cal.ranges.some(([a, b]) => a <= from && b >= to);

  async function ensureRange(from, to, force = false) {
    const c = calState();
    if (!force && covered(from, to)) return;
    c.loading = true;
    try {
      const evs = S.demo ? window.demoCalendarRange(from, to) : await api(`/api/calendar?from=${from}&to=${to}`);
      c.events = c.events.filter(e => e.date < from || e.date > to).concat(evs)
        .sort((x, y) => (x.date + (x.allDay ? '00:00' : x.start || '00:00')).localeCompare(y.date + (y.allDay ? '00:00' : y.start || '00:00')));
      c.ranges = c.ranges.filter(([a, b]) => !(a >= from && b <= to)).concat([[from, to]]);
    } catch (e) { showBanner('行事曆讀取失敗：' + e.message); }
    c.loading = false;
    if (S.tab === 'calendar') render();
  }

  /* 目前畫面需要的資料；force = 新增／修改後重新整理 */
  async function loadCalendar(force = false) {
    const c = calState();
    if (force) c.ranges = [];
    const [f, t] = c.view === 'month' ? gridRange(c.month) : listRange();
    await ensureRange(f, t, force);
  }

  function eventRow(e) {
    const time = e.source === 'train' ? (e.rest ? '休息' : '訓練') : e.allDay ? '整天' : e.start;
    const lock = e.source === 'shift' ? '<span class="pill pill-shift">班表</span>' : e.source === 'appt' ? '<span class="pill pill-appt">預約</span>' : e.source === 'train' ? `<span class="pill pill-train">${e.rest ? '休息' : '健康銀行'}</span>` : '';
    const sub = [!e.allDay && e.end ? `到 ${e.end}` : '', e.location || ''].filter(Boolean).map(esc).join(' · ');
    return `<div class="ev ${e.editable ? 'ev-edit' : ''}">
      <button class="ev-main" ${e.editable ? `data-ev="${esc(e.calendarId || '')}|${esc(e.id)}"` : 'disabled'}>
        <span class="t">${esc(time)}</span>
        <span class="grow"><span class="ev-title">${esc(e.title)} ${lock}</span>${sub ? `<span class="muted">${sub}</span>` : ''}</span>
        ${e.editable ? '<span class="chev" aria-hidden="true"></span>' : ''}</button>${navChip(navLoc(e))}</div>`;
  }
  /* Google 地圖導航（iPhone 有裝 Google Maps 會直接開 App） */
  const mapUrl = loc => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(loc);
  const navChip = loc => loc ? `<a class="nav-chip" href="${mapUrl(loc)}" target="_blank" rel="noopener" aria-label="導航到 ${esc(loc)}">導航</a>` : '';
  /* 地點欄位放的不一定是地址（例如「高碳日」是課表標籤），只有一般行程、班表、預約才給導航 */
  const navLoc = e => e.source === 'train' ? '' : (e.location || '');

  const dotCls = e => e.source === 'shift' ? 'sh' : e.source === 'appt' ? 'ap' : e.source === 'train' ? (e.rest ? 'rs' : 'tr') : '';

  function dayCard(sel, list) {
    return card(dayLabel(sel), (list.length ? list.map(eventRow).join('') : '<div class="empty" style="padding:16px 0">這天沒有行程</div>') +
      `<div class="btn-row" style="margin-top:12px"><button class="btn small" data-ev-new="${sel}">＋ 在 ${md(sel)} 新增行程</button></div>`,
      { tag: S.demo ? '示範' : '', iconFor: '今日行程' });
  }

  function calendarView() {
    const c = calState();
    const [f, t] = c.view === 'month' ? gridRange(c.month) : listRange();
    if (!covered(f, t) && !c.loading) loadCalendar();
    const byDay = {};
    c.events.forEach(e => (byDay[e.date] = byDay[e.date] || []).push(e));
    const today = tpe().date;
    const toggle = `<div class="seg cal-seg" role="radiogroup" aria-label="顯示方式">${[['list', '列表'], ['month', '月曆']]
      .map(([k, v]) => `<button role="radio" aria-checked="${c.view === k}" data-cal-view="${k}">${v}</button>`).join('')}</div>`;
    const loadingNote = !covered(f, t) ? '<div class="muted" style="text-align:center;margin-top:8px">讀取中…</div>' : '';
    let head, body;

    if (c.view === 'month') {
      const [y, m] = c.month.split('-').map(Number);
      const cells = Array.from({ length: 42 }, (_, i) => addDays(f, i)).map(d => {
        const evs = byDay[d] || [];
        const cls = ['mday', monthOf(d) !== c.month ? 'out' : '', d === today ? 'today' : '', d === c.sel ? 'on' : '', ['日', '六'].includes(wdOf(d)) ? 'we' : ''].filter(Boolean).join(' ');
        return `<button class="${cls}" data-day="${d}" aria-label="${md(d)} ${evs.length} 個行程"><span class="dn num">${Number(d.slice(8))}</span>
          <span class="dots">${evs.slice(0, 4).map(e => `<i class="${dotCls(e)}"></i>`).join('')}</span></button>`;
      }).join('');
      head = `<section class="card cal-head">
        <div class="cal-top">${toggle}<button class="btn small primary" id="evNew">＋ 新增</button></div>
        <div class="mnav"><button class="icon-btn sm" data-month="-1" aria-label="上個月">‹</button>
          <b>${y} 年 ${m} 月</b><button class="icon-btn sm" data-month="1" aria-label="下個月">›</button>
          ${c.month !== monthOf(today) ? '<button class="btn small" data-month="today">今天</button>' : ''}</div>
        <div class="mgrid">${'日一二三四五六'.split('').map(w => `<span class="mwd ${'日六'.includes(w) ? 'we' : ''}">${w}</span>`).join('')}${cells}</div>
        <div class="legend"><span><i class="sh"></i>班表</span><span><i class="ap"></i>預約</span><span><i class="tr"></i>訓練</span><span><i></i>行程</span></div>
        ${loadingNote}</section>`;
      body = dayCard(c.sel, byDay[c.sel] || []);
    } else {
      const strip = Array.from({ length: CAL_DAYS }, (_, i) => addDays(f, i)).map(d =>
        `<button class="day ${d === c.sel ? 'on' : ''} ${['日', '六'].includes(wdOf(d)) ? 'we' : ''}" data-day="${d}">
          <span class="wd">${i18nWd(d)}</span><span class="dn num">${Number(d.slice(8))}</span>
          <span class="dots">${(byDay[d] || []).slice(0, 4).map(e => `<i class="${dotCls(e)}"></i>`).join('')}</span></button>`).join('');
      const upcoming = Object.keys(byDay).filter(d => d > c.sel && d <= t).sort().slice(0, 10);
      head = `<section class="card cal-head">
        <div class="cal-top">${toggle}<button class="btn small primary" id="evNew">＋ 新增</button></div>
        <div class="strip" id="strip">${strip}</div>${loadingNote}</section>`;
      body = dayCard(c.sel, byDay[c.sel] || []) +
        (upcoming.length ? card('接下來', upcoming.map(d => `<div class="cal-day">${dayLabel(d)}</div>` + byDay[d].map(eventRow).join('')).join(''), { iconFor: '今日行程' }) : '');
    }
    return head + body + '<div class="muted" style="text-align:center">班表、客人預約和健康銀行課表只能看；其他行程可以點開修改。</div>';
  }
  const i18nWd = d => '週' + wdOf(d);

  /* ---------- 待辦 ---------- */
  async function loadTodos(force = false) {
    if (S.todos && !force) return;
    try { S.todos = S.demo ? (S.todos || window.demoTodos()) : await api('/api/todos'); }
    catch (e) { S.todos = S.todos || []; showBanner('待辦讀取失敗：' + e.message); }
    if (S.tab === 'todo' || S.tab === 'today') render();
  }

  const REPEAT_OPTS = [['', '不重複'], ['monthly', '每月'], ['weekly', '每週'], ['yearly', '每年']];
  const repeatSelect = v => `<select name="repeat">${REPEAT_OPTS.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const repeatText = t => {
    if (!t.repeat || !t.due) return '';
    const d = Number(t.anchorDay || t.due.slice(8));
    if (t.repeat === 'monthly') return `🔁 每月 ${d} 號`;
    if (t.repeat === 'weekly') return `🔁 每週${wdOf(t.due)}`;
    if (t.repeat === 'yearly') return `🔁 每年 ${Number(t.due.slice(5, 7))}/${d}`;
    return '';
  };
  /* 示範模式：本機算下一次日期 */
  const nextDueLocal = (due, repeat, anchor) => {
    const [y, m, d] = due.split('-').map(Number), last = (Y, M) => new Date(Date.UTC(Y, M, 0)).getUTCDate(), f = (Y, M, D) => `${Y}-${String(M).padStart(2, '0')}-${String(D).padStart(2, '0')}`;
    if (repeat === 'weekly') return addDays(due, 7);
    if (repeat === 'monthly') { const Y = m === 12 ? y + 1 : y, M = m === 12 ? 1 : m + 1; return f(Y, M, Math.min(anchor || d, last(Y, M))); }
    return f(y + 1, m, Math.min(anchor || d, last(y + 1, m)));
  };

  function todoRow(t) {
    const today = tpe().date;
    const late = !t.done && t.due && t.due < today;
    const when = [t.due ? dayLabel(t.due) : '', t.time || ''].filter(Boolean).join(' ');
    return `<div class="todo ${t.done ? 'done' : ''}">
      <button class="chk" data-todo-done="${esc(t.id)}" aria-label="${t.done ? '標成未完成' : '完成'}" aria-pressed="${!!t.done}"></button>
      <button class="todo-body" data-todo="${esc(t.id)}"><span class="todo-title">${esc(t.title)}</span>
        ${when || t.remind || t.notes || t.repeat ? `<span class="muted ${late ? 'late' : ''}">${t.remind ? '🔔 ' : ''}${esc(when)}${late ? ' · 逾期' : ''}${t.repeat ? ' · ' + repeatText(t) : ''}${t.notes ? ' · ' + esc(t.notes.slice(0, 30)) : ''}</span>` : ''}</button></div>`;
  }

  function quickAdd() {
    return `<form class="card quick" id="todoQuick" autocomplete="off">
      <div class="q-row"><input name="title" placeholder="新增待辦，例如：回覆廠商報價" maxlength="200" aria-label="待辦內容"><button class="btn primary small" type="submit">加入</button></div>
      <div class="q-opts"><label class="qf"><span>日期</span><input type="date" name="due"></label><label class="qf"><span>時間</span><input type="time" name="time"></label>
        <label class="qf"><span>重複</span>${repeatSelect('')}</label>
        <label class="tog"><input type="checkbox" name="remind"><span>LINE 提醒</span></label></div>
      <div class="field-err" id="quickErr" hidden></div></form>`;
  }

  function todoView() {
    if (!S.todos) { loadTodos(); return quickAdd() + '<div class="loading">讀取待辦…</div>'; }
    const today = tpe().date;
    const open = S.todos.filter(t => !t.done);
    const sortKey = t => (t.due || '9999') + (t.time || '99:99');
    const grp = (title, list) => list.length ? card(title, list.sort((a, b) => sortKey(a).localeCompare(sortKey(b))).map(todoRow).join(''), { iconFor: '待辦' }) : '';
    const html = grp('逾期', open.filter(t => t.due && t.due < today)) +
      grp('今天', open.filter(t => t.due === today)) +
      grp('之後', open.filter(t => t.due && t.due > today)) +
      grp('沒有日期', open.filter(t => !t.due)) +
      grp('已完成', S.todos.filter(t => t.done));
    return quickAdd() + (html || '<div class="empty">還沒有待辦，從上面新增第一件</div>');
  }

  /* 今天頁：今天到期＋逾期的待辦 */
  function todosCard(d) {
    const list = S.todos ? S.todos.filter(t => !t.done && t.due && t.due <= tpe().date) : (d.todos || []);
    if (!list.length) return '';
    return card(`今天要做 <span class="num" style="color:var(--gold)">${list.length}</span>`, list.slice(0, 6).map(todoRow).join(''),
      { more: '<a href="#todo">全部</a>' });
  }

  /* ---------- 底部表單（新增／編輯） ---------- */
  function openSheet(html) {
    const s = $('#sheet');
    s.innerHTML = `<div class="sheet-bg" data-close-sheet></div><div class="sheet-card" role="dialog" aria-modal="true">${html}</div>`;
    s.hidden = false;
    document.body.classList.add('sheet-open');
    setTimeout(() => s.querySelector('input[name="title"]')?.focus(), 50);
  }
  function closeSheet() { const s = $('#sheet'); s.hidden = true; s.innerHTML = ''; document.body.classList.remove('sheet-open'); }

  function eventForm(e) {
    const isNew = !e;
    e = e || { date: S.cal?.sel || tpe().date, start: '09:00', end: '10:00', allDay: false, title: '', location: '', notes: '' };
    return `<form id="evForm" data-key="${isNew ? '' : esc(e.calendarId) + '|' + esc(e.id)}">
      <h3>${isNew ? '新增行程' : '編輯行程'}</h3>
      <label class="f"><span>標題</span><input name="title" value="${esc(e.title)}" maxlength="200" required></label>
      <label class="f"><span>日期</span><input type="date" name="date" value="${esc(e.date)}" required></label>
      <label class="tog f-tog"><input type="checkbox" name="allDay" ${e.allDay ? 'checked' : ''}><span>整天</span></label>
      <div class="f-2" id="evTimes" ${e.allDay ? 'hidden' : ''}><label class="f"><span>開始</span><input type="time" name="start" value="${esc(e.start || '09:00')}"></label>
        <label class="f"><span>結束</span><input type="time" name="end" value="${esc(e.end || '')}"></label></div>
      <label class="f"><span>地點</span><input name="location" value="${esc(e.location || '')}" maxlength="200" placeholder="地址或店名，例如：部落運動"></label>
      <div class="f-nav" id="evNav">${e.location ? `<a class="btn small" href="${mapUrl(e.location)}" target="_blank" rel="noopener">📍 在 Google 地圖導航</a>` : ''}</div>
      <label class="f"><span>備註</span><textarea name="notes" rows="2" maxlength="2000">${esc(e.notes || '')}</textarea></label>
      <div class="field-err" id="formErr" hidden></div>
      <div class="sheet-actions">${isNew ? '' : '<button type="button" class="btn danger" id="evDelete">刪除</button>'}
        <button type="button" class="btn" data-close-sheet>取消</button><button type="submit" class="btn primary">儲存</button></div>
      ${isNew ? '<div class="muted" style="margin-top:10px">會加到你的 Google 主日曆。</div>' : ''}</form>`;
  }

  function todoForm(t) {
    return `<form id="todoForm" data-id="${esc(t.id)}">
      <h3>編輯待辦</h3>
      <label class="f"><span>內容</span><input name="title" value="${esc(t.title)}" maxlength="200" required></label>
      <div class="f-2"><label class="f"><span>日期</span><input type="date" name="due" value="${esc(t.due || '')}"></label>
        <label class="f"><span>時間</span><input type="time" name="time" value="${esc(t.time || '')}"></label></div>
      <label class="f"><span>重複</span>${repeatSelect(t.repeat || '')}</label>
      <label class="tog f-tog"><input type="checkbox" name="remind" ${t.remind ? 'checked' : ''}><span>到時間用 LINE 提醒我</span></label>
      <label class="f"><span>備註</span><textarea name="notes" rows="2" maxlength="2000">${esc(t.notes || '')}</textarea></label>
      <div class="field-err" id="formErr" hidden></div>
      <div class="sheet-actions"><button type="button" class="btn danger" id="todoDelete">刪除</button>
        <button type="button" class="btn" data-close-sheet>取消</button><button type="submit" class="btn primary">儲存</button></div></form>`;
  }

  const formErr = (id, msg) => { const el = $('#' + id); if (!el) return; el.hidden = !msg; el.textContent = msg || ''; };

  async function saveEvent(form) {
    const f = Object.fromEntries(new FormData(form));
    const body = { title: (f.title || '').trim(), date: f.date, allDay: !!f.allDay, start: f.start, end: f.end, location: f.location, notes: f.notes };
    if (!body.title) return formErr('formErr', '請輸入標題');
    if (!body.date) return formErr('formErr', '請選日期');
    if (!body.allDay && !body.start) return formErr('formErr', '請選開始時間');
    if (!body.allDay && body.end && body.end <= body.start) return formErr('formErr', '結束時間要晚於開始時間');
    const key = form.dataset.key;
    try {
      if (S.demo) {
        const ev = { ...body, id: key ? key.split('|')[1] : 'demo-' + Date.now(), calendarId: 'demo', editable: true, source: 'calendar', start: body.allDay ? '' : body.start, end: body.allDay ? '' : body.end };
        S.cal.events = S.cal.events.filter(e => (e.calendarId + '|' + e.id) !== key).concat(ev)
          .sort((a, b) => (a.date + (a.start || '00:00')).localeCompare(b.date + (b.start || '00:00')));
      } else if (key) {
        const [calendarId, id] = key.split('|');
        await api('/api/calendar/update', { method: 'POST', body: { ...body, calendarId, id } });
      } else {
        await api('/api/calendar/create', { method: 'POST', body });
      }
      closeSheet();
      S.cal.sel = body.date;
      if (S.cal.view === 'month') S.cal.month = monthOf(body.date);
      if (!S.demo) await loadCalendar(true); else render();
    } catch (e) { formErr('formErr', e.message); }
  }

  async function saveTodoForm(form) {
    const f = Object.fromEntries(new FormData(form));
    const body = { id: form.dataset.id, title: (f.title || '').trim(), due: f.due || '', time: f.time || '', remind: !!f.remind, notes: f.notes || '', repeat: f.repeat || '' };
    if (!body.title) return formErr('formErr', '請輸入內容');
    if (body.repeat && !body.due) return formErr('formErr', '重複的待辦請選第一次的日期');
    if (body.remind && !body.due) return formErr('formErr', '要提醒的話請選日期');
    try {
      if (!S.demo) await api('/api/todos/update', { method: 'POST', body });
      S.todos = S.todos.map(t => t.id === body.id ? { ...t, ...body } : t);
      closeSheet(); render();
    } catch (e) { formErr('formErr', e.message); }
  }

  async function quickAddTodo(form) {
    const f = Object.fromEntries(new FormData(form));
    const body = { title: (f.title || '').trim(), due: f.due || '', time: f.time || '', remind: !!f.remind, repeat: f.repeat || '' };
    if (!body.title) return formErr('quickErr', '請輸入待辦內容');
    if (body.repeat && !body.due) return formErr('quickErr', '重複的待辦請選第一次的日期');
    if (body.remind && !body.due) return formErr('quickErr', '要 LINE 提醒的話請選日期');
    try {
      const id = S.demo ? 'demo-' + Date.now() : (await api('/api/todos/create', { method: 'POST', body })).id;
      S.todos = [{ id, ...body, anchorDay: body.repeat && body.due ? Number(body.due.slice(8)) : null, notes: '', done: false, createdAt: Date.now() }, ...(S.todos || [])];
      render();
      setTimeout(() => $('#todoQuick input[name="title"]')?.focus(), 30);
    } catch (e) { formErr('quickErr', e.message); }
  }

  async function toggleTodo(id) {
    const t = (S.todos || []).find(x => x.id === id) || (S.dash?.todos || []).find(x => x.id === id);
    if (!t) return;
    const done = !t.done;
    S.todos = (S.todos || []).map(x => x.id === id ? { ...x, done, doneAt: done ? Date.now() : null } : x);
    if (S.dash?.todos) S.dash.todos = S.dash.todos.filter(x => x.id !== id || !done);
    render();
    if (S.demo) {
      if (done && t.repeat && t.due && !t.spawnedNext) {
        const nd = nextDueLocal(t.due, t.repeat, t.anchorDay);
        S.todos = S.todos.map(x => x.id === id ? { ...x, spawnedNext: true } : x).concat({ ...t, id: 'demo-' + Date.now(), due: nd, anchorDay: t.anchorDay || Number(t.due.slice(8)), done: false, doneAt: null, spawnedNext: false });
        showBanner(`🔁 已排好下一次：${dayLabel(nd)}`, 'ok'); render();
      }
      return;
    }
    api('/api/todos/update', { method: 'POST', body: { id, done } })
      .then(r => { if (r.nextId) { showBanner(`🔁 已排好下一次：${dayLabel(r.nextDue)}`, 'ok'); loadTodos(true); } })
      .catch(err => showBanner(err.message));
  }

  /* 標成已處理後，告訴你 Gmail／Spark 有沒有同步成已讀 */
  function mailSyncNote(r) {
    if (!r) return;
    if (r.needsRelink?.length) showBanner(`已從 App 清除；${r.needsRelink.join('、')} 要到設定重新連結 Google 帳號，才能同步成 Gmail 已讀`);
    else if (r.synced) showBanner(`✅ 已清除，Gmail／Spark 也標成已讀（${r.synced} 封）`, 'ok');
  }

  /* ---------- 在 App 裡讀信 ---------- */
  const linkify = t => esc(t).replace(/https?:\/\/[^\s<>"'（）)]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
  async function openMail(id) {
    const m0 = (S.dash?.mail || []).find(x => x.id === id) || {};
    openSheet(`<div class="mail-read"><h3>${esc(m0.subject || '讀取中…')}</h3><div class="muted">${esc(m0.from || '')}</div><div class="loading" style="padding:30px 0">讀取信件…</div></div>`);
    let m;
    try {
      m = S.demo ? { ...m0, text: '（示範模式沒有信件內容）\n\n' + (m0.summary || ''), date: '', to: '', attachments: [] } : await api('/api/mail/read?id=' + encodeURIComponent(id));
    } catch (e) {
      $('#sheet .loading').outerHTML = `<div class="field-err" style="margin:16px 0">讀信失敗：${esc(e.message)}</div><div class="sheet-actions"><button class="btn" data-close-sheet>關閉</button></div>`;
      return;
    }
    if ($('#sheet').hidden) return;
    $('#sheet .sheet-card').innerHTML = `<div class="mail-read">
      <h3>${esc(m.subject || '（無主旨）')}</h3>
      <div class="mail-meta"><div><b>${esc(m.from)}</b></div><div class="muted">${[m.date, m.account ? '收件信箱 ' + m.account : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      ${m.summary ? `<div class="callout"><b>重點：</b>${esc(m.summary)}</div>` : ''}
      <div class="mail-text">${linkify(m.text || '')}</div>
      ${m.attachments?.length ? `<div class="muted" style="margin-top:12px">📎 附件：${m.attachments.map(esc).join('、')}（請到 Gmail／Spark 開啟）</div>` : ''}
      <div class="sheet-actions mail-actions">
        <a class="btn" href="readdle-spark://">開 Spark</a><a class="btn" href="googlegmail://">開 Gmail</a>
        <button class="btn primary" data-done="${esc(id)}" data-close-after>標成已處理</button></div></div>`;
  }

  /* ---------- 分頁 ---------- */
  function todayView(d) {
    const md = mode();
    const parts = {
      morning: [contestCard, briefCard, trainingCard, todosCard, clinicLogCard, timelineCard, upcomingApptsCard, mailCard, marketCard, newsCard],
      training: [trainingCard, macrosCard, todosCard, timelineCard, contestCard],
      prep: [briefCard, todosCard, timelineCard, upcomingApptsCard, mailCard, trainingCard, marketCard, newsCard, macrosCard],
      clinic: [clinicLogCard, todosCard, macrosCard, d2 => mailCard(d2, { limit: 2 }), timelineCard, upcomingApptsCard, trainingCard],
      evening: [macrosCard, clinicLogCard, tomorrowTrainingCard, todosCard, mailCard, timelineCard, upcomingApptsCard, marketCard, newsCard, contestCard],
      off: [contestCard, briefCard, trainingCard, todosCard, clinicLogCard, timelineCard, upcomingApptsCard, macrosCard, mailCard, marketCard, newsCard],
    }[md];
    return parts.map(f => f(d)).join('');
  }

  function mailView(d) {
    const action = d.mail.filter(m => m.category === 'action');
    const fyi = d.mail.filter(m => m.category === 'fyi');
    return card(`需要你處理 <span class="num" style="color:var(--bad)">${action.length}</span>`, action.length ? mailItems(action) : '<div class="sub">沒有待處理的信 🎉</div>', { tag: demoTag('mail') }) +
      (fyi.length ? card('看看就好', mailItems(fyi), { tag: demoTag('mail'), more: `<button class="btn small" data-clear-mail="fyi">全部清除</button>` }) : '') +
      `<div class="muted" style="text-align:center">LINE 訊息不會出現在這裡（LINE 不開放讀取個人聊天）</div>`;
  }

  function marketView(d) { return marketCard(d, true) + newsCard(d, 20); }
  function prepView(d) { return contestCard(d) + trainingCard(d, true) + macrosCard(d) + weightCard(d) + mealsCard(d); }

  function settingsView(d) {
    const src = { calendar: '行事曆＋班表', clinic: '診所預約', mail: 'Gmail', positions: '台股／美股', training: '健康銀行', nutrition: 'FatSecret', news: '新聞' };
    const status = Object.entries(src).map(([k, label]) => {
      const v = d.sources?.[k] || '—';
      const c = v.startsWith('error') ? 'error' : v;
      const txt = v === 'live' ? '已連線' : v === 'demo' ? '示範資料' : v === 'partial' ? '部分示範' : v.startsWith('error') ? v.replace('error: ', '錯誤：') : '—';
      return `<div class="row"><span class="grow"><span class="status-dot ${c}"></span>${label}</span><span class="r sub ellipsis" style="max-width:55%">${esc(txt)}</span></div>`;
    }).join('');
    const theme = getTheme();
    const look = `<div class="seg" role="radiogroup" aria-label="外觀">${[['auto', '自動'], ['light', '淺色'], ['dark', '深色']]
      .map(([k, v]) => `<button role="radio" aria-checked="${theme === k}" data-theme-pick="${k}">${v}</button>`).join('')}</div>
      <div class="muted" style="margin-top:8px">「自動」會跟著 iPhone 的深淺色設定；這個選擇只存在這台裝置。</div>`;
    const sMode = window.Seasons ? Seasons.getMode() : 'auto', sPrev = window.Seasons ? Seasons.getPreview() : '';
    const now = window.Seasons ? Seasons.detect(tpe().date, S.dash?.contest?.date) : '';
    const seasonHtml = `<div class="seg" role="radiogroup" aria-label="節日主題" style="grid-template-columns:1fr 1fr">${[['auto', '依日期自動'], ['off', '關閉']]
      .map(([k, v]) => `<button role="radio" aria-checked="${sMode === k}" data-season-mode="${k}">${v}</button>`).join('')}</div>
      <div class="muted" style="margin:10px 0 6px">${now ? `現在是「${Seasons.NAMES[now]}」期間。` : '現在沒有節日，'}可以先預覽看看：</div>
      <div class="chip-row">${['xmas', 'newyear', 'lunar', 'valentine', 'contest'].map(k => `<button class="pchip ${sPrev === k ? 'on' : ''}" data-season-preview="${k}">${Seasons.NAMES[k]}</button>`).join('')}
        ${sPrev ? '<button class="pchip" data-season-preview="">結束預覽</button>' : ''}</div>
      <div class="muted" style="margin-top:8px">聖誕 12/1–12/26、跨年 12/27–1/3、農曆新年前後 7 天、情人節 2/12–2/14、比賽前 7 天。</div>`;
    const lookCard = card('外觀', look) + card('節日主題', seasonHtml, { iconFor: '外觀' });
    if (S.demo) return lookCard + card('資料來源', status) + card('示範模式', '<div class="sub">目前是示範模式（還沒部署後端）。部署到 Firebase 並登入後，就能連結 Gmail、設定 LINE 推播、調整餐次與價格警示。設定步驟見 README。</div>');

    const acc = S.accounts;
    const google = acc?.google === null ? '<div class="sub">後端還沒設定 Google 授權（GOOGLE_CLIENT_ID）</div>' :
      (acc?.google || []).map(e => `<div class="row"><span class="grow ellipsis">${esc(e)}</span><button class="btn small" data-rm-google="${esc(e)}">移除</button></div>`).join('') +
      `<div class="btn-row"><button class="btn" id="addGoogle">＋ 連結 Google 帳號</button></div><div class="muted" style="margin-top:6px">9 個信箱逐一連結；行事曆與試算表會用 CALENDAR_ACCOUNT 那個帳號。</div>`;
    const line = !acc ? '' : !acc.line.ready ? '<div class="sub">後端還沒設定 LINE_CHANNEL_TOKEN</div>' :
      acc.line.bound ? `<div class="sub">已綁定 ✅</div><div class="btn-row"><button class="btn" id="testPush">送一則測試推播</button><button class="btn" id="runBrief">現在產生晨間簡報</button></div>` :
        `<div class="sub">還沒綁定。按下面按鈕取得代碼，再在 LINE 傳給官方帳號：</div><div id="bindBox"></div><div class="btn-row"><button class="btn" id="bindLine">取得綁定代碼</button></div>`;

    const p = S.prefs;
    const meals = !p ? '' : p.meals.map((m, i) => `<div class="field"><input data-meal-name="${i}" value="${esc(m.name)}"><input type="time" data-meal-time="${i}" value="${esc(m.time)}"><button class="btn small" data-meal-del="${i}">刪</button></div>`).join('') +
      `<div class="btn-row"><button class="btn small" id="mealAdd">＋ 加一餐</button><button class="btn small primary" id="mealSave">儲存</button></div><div class="muted">上班時間的餐，會自動移到最近的病人空檔並推 LINE 提醒。</div>`;
    const alerts = !p ? '' : (p.alerts || []).map((a, i) => `<div class="row"><span class="grow"><span class="num">${esc(a.symbol)}</span> ${a.op === '>=' ? '≥' : '≤'} <span class="num">${esc(a.price)}</span>${a.urgent ? ' <span class="tag" style="color:var(--bad)">緊急</span>' : ''}<div class="muted">${esc(a.note || '')}</div></span><button class="btn small" data-alert-del="${i}">刪</button></div>`).join('') +
      `<div class="field"><input id="alSym" placeholder="代號 2330 / NVDA / MXF…" autocapitalize="characters"><select id="alOp" style="flex:none;width:64px"><option value="<=">≤</option><option value=">=">≥</option></select><input id="alPrice" type="number" inputmode="decimal" placeholder="價格" style="flex:none;width:96px"></div>
       <div class="field"><input id="alNote" placeholder="備註（例如：停損）"><label class="sub" style="white-space:nowrap"><input type="checkbox" id="alUrgent"> 緊急</label><button class="btn small primary" id="alAdd">加入</button></div>
       <div class="muted">「緊急」的警示在安靜時段（${esc(p.quietHours.start)}–${esc(p.quietHours.end)}）也會推播。</div>`;
    const topics = !p ? '' : `<div class="field"><span class="sub" style="width:40px">醫美</span><input id="tpA" value="${esc(p.newsTopics.aesthetic.join('、'))}"></div>
      <div class="field"><span class="sub" style="width:40px">投資</span><input id="tpI" value="${esc(p.newsTopics.invest.join('、'))}"></div>
      <div class="btn-row"><button class="btn small primary" id="tpSave">儲存</button></div><div class="muted">持股名稱會自動加入投資新聞的搜尋。</div>`;

    const fs = acc?.fatsecret;
    const fatsecret = !fs ? '' : !fs.configured ? '<div class="sub">後端還沒設定 FatSecret 的 Consumer Key／Secret</div>' :
      `<div class="sub">${fs.linked ? '已連結 ✅' : '還沒連結。按下面按鈕，用你的 FatSecret 帳號同意讀取飲食日記。'}</div>
       <div class="btn-row"><button class="btn" id="linkFatsecret">${fs.linked ? '重新連結' : '連結 FatSecret'}</button></div>`;
    return lookCard + card('資料來源', status) + card('Gmail 帳號', google) + card('LINE 推播', line) + card('FatSecret', fatsecret) +
      card('餐次', meals) + card('價格警示', alerts) + card('新聞關鍵字', topics) +
      `<div class="muted" style="text-align:center">登入：${esc(S.user?.email || '')} · <a href="#" id="signOut">登出</a></div>`;
  }

  /* ---------- render ---------- */
  function render() {
    const d = S.dash;
    const t = tpe();
    const m = t.minutes;
    const base = m < 11 * 60 ? '早安，George' : m < 18 * 60 ? '午安，George' : '晚安，George';
    const sk = season();
    $('#hdrGreet').textContent = window.Seasons ? Seasons.greeting(sk, t.date, base) : base;
    if (window.Seasons && S.seasonKey !== sk) { S.seasonKey = sk; Seasons.decorate(sk); }
    $('#hdrDate').innerHTML = d ? `${Number(d.date.slice(5, 7))}月${Number(d.date.slice(8))}日<small>星期${esc(d.weekday)}</small>` : '今日';
    $('#modeBtn').textContent = MODES[mode()] + (S.modeOverride ? '（手動）' : '');
    $('#modeBtn').hidden = S.tab !== 'today';
    document.querySelectorAll('.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === S.tab ? 'page' : 'false'));
    const action = d ? d.mail.filter(m => m.category === 'action').length : 0;
    $('#mailBadge').hidden = !action; $('#mailBadge').textContent = action;
    if (!d) return;
    if (d.date !== t.date && !S.loading) load();
    const view = { today: todayView, calendar: calendarView, todo: todoView, mail: mailView, market: marketView, prep: prepView, settings: settingsView }[S.tab] || todayView;
    const sl = $('#strip')?.scrollLeft;
    $('#main').innerHTML = view(d) + `<div class="muted" style="text-align:center;padding:4px 0 8px">更新於 ${new Date(d.generatedAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Taipei' })}${S.demo ? ' · 示範模式' : ''}</div>`;
    if (sl != null && $('#strip')) $('#strip').scrollLeft = sl;
  }

  /* ---------- 節日主題 ---------- */
  const season = () => window.Seasons ? Seasons.current(tpe().date, S.dash?.contest?.date) : '';

  /* ---------- 外觀 ---------- */
  function getTheme() { try { return localStorage.getItem('theme') || 'auto'; } catch { return 'auto'; } }
  function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    try { t === 'auto' ? localStorage.removeItem('theme') : localStorage.setItem('theme', t); } catch { }
    // 狀態列顏色跟著換
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.setAttribute('content', dark ? '#121822' : '#f6efe3'); m.removeAttribute('media'); });
  }

  /* ---------- 互動 ---------- */
  function route() {
    S.tab = (location.hash.replace('#', '') || 'today');
    if (!['today', 'calendar', 'todo', 'mail', 'market', 'prep', 'settings'].includes(S.tab)) S.tab = 'today';
    if (S.tab === 'calendar') loadCalendar();
    if (S.tab === 'todo' || S.tab === 'today') loadTodos();
    if (S.tab === 'settings' && !S.demo && !S.prefs) loadSettings();
    render();
    $('#main').scrollTop = 0;
  }

  async function loadSettings() {
    try { [S.prefs, S.accounts] = await Promise.all([api('/api/prefs'), api('/api/accounts')]); render(); }
    catch (e) { showBanner('設定讀取失敗：' + e.message); }
  }
  async function savePrefs(patch) {
    try { S.prefs = await api('/api/prefs', { method: 'POST', body: patch }); showBanner(''); render(); load(true); }
    catch (e) { showBanner('儲存失敗：' + e.message); }
  }

  document.addEventListener('click', async e => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.id === 'refreshBtn') return refreshAll();
    if (t.id === 'modeBtn') {
      const menu = $('#modeMenu');
      menu.innerHTML = `<button data-mode="">自動（${MODES[autoMode(S.dash)]}）</button>` + Object.entries(MODES).map(([k, v]) => `<button data-mode="${k}" aria-current="${S.modeOverride === k}">${v}</button>`).join('');
      menu.hidden = !menu.hidden;
      return;
    }
    if (t.dataset.themePick) { applyTheme(t.dataset.themePick); return render(); }
    if (t.dataset.seasonMode) { Seasons.setMode(t.dataset.seasonMode); Seasons.setPreview(''); return render(); }
    if (t.dataset.seasonPreview !== undefined) { Seasons.setPreview(t.dataset.seasonPreview); render(); if (t.dataset.seasonPreview) showBanner(`正在預覽「${Seasons.NAMES[t.dataset.seasonPreview]}」主題，回到「今天」看看`, 'ok'); return; }
    if (t.dataset.closeSheet !== undefined) return closeSheet();
    if (t.dataset.day) {
      const c = calState(); c.sel = t.dataset.day;
      if (c.view === 'month' && monthOf(c.sel) !== c.month) c.month = monthOf(c.sel);
      render();
      if (c.view === 'month') setTimeout(() => document.querySelector('main section.card:nth-of-type(2)')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
      return;
    }
    if (t.dataset.sec) { toggleSec(t.dataset.sec); render(); return; }
    if (t.dataset.calView) { const c = calState(); c.view = t.dataset.calView; c.month = monthOf(c.sel); try { localStorage.setItem('calView', c.view); } catch { } render(); return; }
    if (t.dataset.month) {
      const c = calState();
      if (t.dataset.month === 'today') { c.month = monthOf(tpe().date); c.sel = tpe().date; }
      else { c.month = addMonths(c.month, Number(t.dataset.month)); c.sel = c.month === monthOf(tpe().date) ? tpe().date : c.month + '-01'; }
      render(); return;
    }
    if (t.dataset.evNew) { calState().sel = t.dataset.evNew; return openSheet(eventForm(null)); }
    if (t.id === 'evNew') return openSheet(eventForm(null));
    if (t.dataset.ev) { const ev = S.cal.events.find(e => (e.calendarId + '|' + e.id) === t.dataset.ev); if (ev) openSheet(eventForm(ev)); return; }
    if (t.id === 'evDelete') {
      const key = $('#evForm').dataset.key, [calendarId, id] = key.split('|');
      if (!confirm('刪除這個行程？Google 日曆裡也會一起刪除。')) return;
      try { if (!S.demo) await api('/api/calendar/delete', { method: 'POST', body: { calendarId, id } }); S.cal.events = S.cal.events.filter(e => (e.calendarId + '|' + e.id) !== key); closeSheet(); render(); }
      catch (err) { formErr('formErr', err.message); }
      return;
    }
    if (t.dataset.todoDone) return toggleTodo(t.dataset.todoDone);
    if (t.dataset.todo) { const td = (S.todos || []).find(x => x.id === t.dataset.todo) || (S.dash?.todos || []).find(x => x.id === t.dataset.todo); if (td) openSheet(todoForm(td)); return; }
    if (t.id === 'todoDelete') {
      const id = $('#todoForm').dataset.id;
      if (!confirm('刪除這個待辦？')) return;
      try { if (!S.demo) await api('/api/todos/delete', { method: 'POST', body: { id } }); S.todos = S.todos.filter(x => x.id !== id); if (S.dash?.todos) S.dash.todos = S.dash.todos.filter(x => x.id !== id); closeSheet(); render(); }
      catch (err) { formErr('formErr', err.message); }
      return;
    }
    if (t.dataset.mode !== undefined) { S.modeOverride = t.dataset.mode || null; $('#modeMenu').hidden = true; return render(); }
    if (t.dataset.mail) return openMail(t.dataset.mail);
    if (t.dataset.clearMail) {
      const ids = S.dash.mail.filter(m => m.category === t.dataset.clearMail).map(m => m.id);
      if (!ids.length) return;
      S.dash.mail = S.dash.mail.filter(m => !ids.includes(m.id));
      render();
      showBanner(`清除 ${ids.length} 封中…`, 'info');
      if (!S.demo) api('/api/mail/done-many', { method: 'POST', body: { ids } }).then(mailSyncNote).catch(err => showBanner('清除失敗：' + err.message));
      return;
    }
    if (t.dataset.done) {
      const id = t.dataset.done;
      if (t.dataset.closeAfter !== undefined) closeSheet();
      S.dash.mail = S.dash.mail.filter(m => m.id !== id);
      render();
      if (!S.demo) api('/api/mail/done', { method: 'POST', body: { id } }).then(mailSyncNote).catch(err => showBanner(err.message));
      return;
    }
    if (S.demo) return;
    try {
      if (t.id === 'addGoogle') { const { url } = await api('/api/accounts/google/start', { method: 'POST' }); location.href = url; }
      if (t.dataset.rmGoogle && confirm(`移除 ${t.dataset.rmGoogle}？之後不會再讀這個信箱。`)) { await api('/api/accounts/google/remove', { method: 'POST', body: { email: t.dataset.rmGoogle } }); loadSettings(); }
      if (t.id === 'linkFatsecret') { const { url } = await api('/api/fatsecret/start', { method: 'POST' }); location.href = url; }
      if (t.id === 'bindLine') { const { code } = await api('/api/line/bind', { method: 'POST' }); $('#bindBox').innerHTML = `<div class="code">綁定 ${esc(code)}</div><div class="muted">在 LINE 對官方帳號傳上面這段文字（含「綁定」兩個字）。</div>`; }
      if (t.id === 'testPush') { const r = await api('/api/test-push', { method: 'POST' }); showBanner(r.ok ? '✅ 已送出，看看 LINE' : '推播失敗，請檢查 LINE 設定', r.ok ? 'ok' : ''); }
      if (t.id === 'runBrief') {
        if (t.disabled) return;
        t.disabled = true; t.textContent = '產生中…（約 30 秒）';
        showBanner('正在產生晨間簡報：整理行程、信件、市場和新聞…', 'info');
        try {
          const r = await api('/api/brief/run', { method: 'POST', body: { push: true } });
          showBanner(r.pushed ? '✅ 晨間簡報已產生，並推到你的 LINE' : '晨間簡報已產生，但 LINE 推播失敗（請檢查 LINE 設定）', r.pushed ? 'ok' : '');
          load(true);
        } catch (err) { showBanner('產生失敗：' + err.message); }
        finally { t.disabled = false; t.textContent = '現在產生晨間簡報'; }
      }
      if (t.id === 'mealAdd') { S.prefs.meals.push({ name: `第 ${S.prefs.meals.length + 1} 餐`, time: '12:00' }); render(); }
      if (t.dataset.mealDel) { S.prefs.meals.splice(Number(t.dataset.mealDel), 1); render(); }
      if (t.id === 'mealSave') {
        const meals = S.prefs.meals.map((m, i) => ({ name: $(`[data-meal-name="${i}"]`).value.trim() || m.name, time: $(`[data-meal-time="${i}"]`).value || m.time }))
          .sort((a, b) => a.time.localeCompare(b.time));
        savePrefs({ meals });
      }
      if (t.id === 'alAdd') {
        const symbol = $('#alSym').value.trim().toUpperCase(), price = Number($('#alPrice').value);
        if (!symbol || !price) return showBanner('請輸入代號和價格');
        savePrefs({ alerts: [...(S.prefs.alerts || []), { id: Date.now().toString(36), symbol, op: $('#alOp').value, price, note: $('#alNote').value.trim(), urgent: $('#alUrgent').checked }] });
      }
      if (t.dataset.alertDel) { const alerts = [...S.prefs.alerts]; alerts.splice(Number(t.dataset.alertDel), 1); savePrefs({ alerts }); }
      if (t.id === 'tpSave') {
        const split = s => s.split(/[、,，\s]+/).map(x => x.trim()).filter(Boolean);
        savePrefs({ newsTopics: { aesthetic: split($('#tpA').value), invest: split($('#tpI').value) } });
      }
      if (t.id === 'signOut') { e.preventDefault(); await auth.signOut(); location.reload(); }
    } catch (err) { showBanner(err.message); }
  });

  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'evForm') saveEvent(e.target);
    if (e.target.id === 'todoForm') saveTodoForm(e.target);
    if (e.target.id === 'todoQuick') quickAddTodo(e.target);
  });
  document.addEventListener('change', e => {
    if (e.target.name === 'allDay') { const tm = $('#evTimes'); if (tm) tm.hidden = e.target.checked; }
  });
  document.addEventListener('input', e => {
    if (e.target.name === 'location' && e.target.closest('#evForm')) { const v = e.target.value.trim(); $('#evNav').innerHTML = v ? `<a class="btn small" href="${mapUrl(v)}" target="_blank" rel="noopener">📍 在 Google 地圖導航</a>` : ''; } if (e.target.closest('#todoQuick')) formErr('quickErr', ''); if (e.target.closest('#sheet')) formErr('formErr', ''); });
  window.addEventListener('hashchange', route);
  // 每分鐘重畫（模式切換、已過的行程變淡）；回到 App 時更新資料
  setInterval(() => { const a = document.activeElement; if (!$('#sheet').hidden || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return; render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.dash && Date.now() - S.dash.generatedAt > 5 * 60000) load(); });

  /* ---------- 啟動 ---------- */
  async function boot() {
    if (getTheme() !== 'auto') applyTheme(getTheme());
    try { const c = JSON.parse(localStorage.getItem('dash') || 'null'); if (c) S.dash = c; } catch { }
    let cfg = null;
    try { const r = await fetch('/__/firebase/init.json'); if (r.ok) cfg = await r.json(); } catch { }
    if (!cfg || !window.firebase) {
      S.demo = true; route(); return load();
    }
    // 登入走 App 自己的網域（web.app 也提供 /__/auth/handler），
    // 否則 Safari／Chrome 封鎖跨網域儲存，redirect 登入回來會變成沒登入。
    if (/\.web\.app$|\.firebaseapp\.com$/.test(location.hostname)) cfg.authDomain = location.host;
    firebase.initializeApp(cfg);
    auth = firebase.auth();
    auth.onAuthStateChanged(u => {
      S.user = u;
      if (!u) {
        $('#main').innerHTML = `<div class="signin"><img src="icon-180.png" alt=""><h1>今日</h1><p class="sub">用你的 Google 帳號登入</p><button class="btn primary" id="signIn">使用 Google 登入</button></div>`;
        $('#signIn').onclick = () => auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());
        return;
      }
      route(); load();
    });
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  boot();
})();
