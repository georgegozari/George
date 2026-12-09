// 示範資料（還沒部署後端、或本機預覽時使用）。格式和 /api/today 回傳的一樣。
window.demoDashboard = function (date) {
  const add = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const days = Math.round((new Date('2027-04-12T00:00:00Z') - new Date(date + 'T00:00:00Z')) / 86400000);
  const wd = '日一二三四五六'[new Date(date + 'T00:00:00Z').getUTCDay()];
  const appts = [
    ['11:00', '11:30', '陳O如', '肉毒 · 咬肌'], ['11:30', '12:30', '林O君', '音波拉提 600 發'],
    ['13:30', '14:00', '王O婷', '玻尿酸 · 淚溝'], ['14:30', '15:00', '張O華', '回診'],
    ['16:00', '16:30', '李O萱', '肉毒 · 抬頭紋'], ['16:30', '17:00', '黃O', '肉毒 · 皺眉紋'],
    ['17:30', '18:00', '吳O庭', '諮詢'], ['18:00', '19:00', '周O妤', '皮秒雷射'],
  ].map(([start, end, customer, service]) => ({ date, start, end, customer, service, location: '信義院區' }));
  return {
    date, weekday: wd, generatedAt: Date.now(), demo: true,
    contest: { name: 'ANBC', date: '2027-04-12', daysLeft: days, weeks: Math.floor(days / 7), days: days % 7 },
    events: [
      { start: '08:30', end: '09:45', title: '訓練：背＋二頭', source: 'calendar' },
      { start: '11:00', end: '19:30', title: '上班 · 信義院區', source: 'shift', location: '信義院區' },
      { start: '20:30', end: '21:00', title: '跟教練視訊 check-in', source: 'calendar' },
    ],
    shift: { location: '信義院區', start: '11:00', end: '19:30' },
    appointments: appts,
    gaps: [{ start: '13:00', end: '13:30', minutes: 30 }, { start: '14:00', end: '14:30', minutes: 30 }, { start: '15:00', end: '16:00', minutes: 60 }, { start: '17:00', end: '17:30', minutes: 30 }, { start: '19:00', end: '19:30', minutes: 30 }],
    meals: [
      { name: '第 1 餐', time: '06:45', at: '06:45' }, { name: '第 2 餐（練後）', time: '09:45', at: '09:45' },
      { name: '第 3 餐', time: '12:30', at: '13:00', note: '13:00–13:30 有 30 分鐘空檔' },
      { name: '第 4 餐', time: '15:30', at: '15:30' }, { name: '第 5 餐', time: '19:00', at: '19:00' }, { name: '第 6 餐', time: '21:30', at: '21:30' },
    ],
    mail: [
      { id: 'd1', account: 'clinic@…', from: '原廠業務 王經理', subject: '新一批玻尿酸報價單', summary: '附上明年度報價，請在週五前回覆是否續約。', category: 'action', urgent: false },
      { id: 'd2', account: 'personal@…', from: 'Coach', subject: '本週菜單調整', summary: '碳水從 250g 降到 230g，週三加一次有氧。', category: 'action', urgent: true },
      { id: 'd3', account: 'company@…', from: '會計師事務所', subject: '11 月營業稅申報資料', summary: '請在 12/10 前補齊 11 月發票。', category: 'action', urgent: false },
      { id: 'd4', account: 'invest@…', from: 'IBKR', subject: 'Monthly statement', summary: '11 月對帳單已產生。', category: 'fyi', urgent: false },
    ],
    positions: {
      tw: [{ code: '2330', name: '台積電', qty: 2000, cost: 980, price: 1035, ref: 1028 }, { code: '0050', name: '元大台灣50', qty: 3000, cost: 182, price: 196.5, ref: 197.2 }],
      futures: [{ code: 'MXF', name: '小台指', qty: 2, cost: 23150, price: 23310, ref: 23355, mult: 50, session: '夜盤' }],
      us: [{ code: 'NVDA', name: 'NVIDIA', qty: 50, cost: 132, price: 178.4, ref: 172.1 }, { code: 'GOOGL', name: 'Alphabet', qty: 30, cost: 165, price: 192.3, ref: 193.0 }],
      indices: [{ name: '加權指數', price: 41119.55, changePct: 4.61 }, { name: '台指期', price: 41180, change: 1820, changePct: 4.62 }, { name: 'S&P 500', price: 6812, changePct: 0.8 }, { name: 'NASDAQ', price: 23105, changePct: 1.1 }, { name: '道瓊', price: 47210, changePct: -0.2 }],
    },
    portfolio: { twDayPL: 11900, futDayPL: -4500, usDayPL: 294, movers: [{ code: 'NVDA', name: 'NVIDIA', pct: 3.66 }] },
    news: [
      { topic: 'aesthetic', title: '衛福部擬加強醫美診所廣告管理', summary: '新草案要求療程廣告須標示風險與醫師資格，預計明年上路。', why: '影響診所行銷', url: '', source: '示範' },
      { topic: 'aesthetic', title: '新一代膠原蛋白增生劑在台取得許可證', summary: '適應症為中重度臉頰凹陷，預計第一季上市。', why: '新療程選項', url: '', source: '示範' },
      { topic: 'invest', title: 'Fed 會議紀要偏鴿，美股四大指數收高', summary: '市場預期明年上半年再降息一碼，科技股領漲。', why: '美股持股', url: '', source: '示範' },
      { topic: 'invest', title: '外資連三日買超台股，聚焦半導體', summary: '台積電、聯發科獲外資加碼，台指期夜盤小跌。', why: '台積電、小台', url: '', source: '示範' },
    ],
    training: {
      date, rest: false, focus: '背＋二頭',
      items: [
        { name: '滑輪下拉', sets: 4, reps: '10-12', weight: 65, last: '62.5kg × 12', doneSets: 4, done: true },
        { name: '槓鈴划船', sets: 4, reps: '8-10', weight: 80, last: '77.5kg × 10', doneSets: 2, done: false },
        { name: '單臂啞鈴划船', sets: 3, reps: '12', weight: 36, last: '34kg × 12' },
        { name: '直立式划船機', sets: 3, reps: '12-15', weight: 50, last: '50kg × 13' },
        { name: '槓鈴彎舉', sets: 3, reps: '10', weight: 35, last: '32.5kg × 10' },
        { name: '錘式彎舉', sets: 3, reps: '12', weight: 16, last: '16kg × 11' },
      ],
      cardio: '練後 LISS 30 分鐘', coachNote: '划船注意肩胛後收，下拉不要借力。',
      targets: { protein: 230, carbs: 250, fat: 55 },
      weightTrend: Array.from({ length: 14 }, (_, i) => ({ date: add(date, i - 13), kg: +(82.4 - i * 0.09 + (i % 3 ? 0.2 : -0.15)).toFixed(1) })),
    },
    nutrition: { protein: 145, carbs: 160, fat: 35, kcal: 1535, meals: 4 },
    alerts: [],
    sources: { calendar: 'demo', clinic: 'demo', mail: 'demo', positions: 'demo', training: 'demo', nutrition: 'demo', news: 'demo' },
    todos: [],
    clinicLog: { url: 'https://claude.ai/artifact/3Ph3JznQWMJBWkbgFRWeri', sheet: '115年11月', found: true, total: 29390, hours: 8, monthTotal: 155640, days: 4, note: '',
      items: [{ name: '肉毒 (U)', qty: 44 }, { name: '音波 (條)', qty: 1100 }, { name: '皮秒', qty: 2 }, { name: '蜂巢 (<2000=1, >2000=2, >4000=3)', qty: 1 },
        { name: '心動光全臉', qty: 1 }, { name: '鳳凰 無雙 臉/身體', qty: 1 }, { name: '鳳凰 or 無雙眼周', qty: 1 }, { name: 'Vitallight, Volite, Vobella, Voluma, V50, 消脂針', qty: 4 },
        { name: 'JVL小', qty: 1 }, { name: 'PLT (瓶)', qty: 15 }, { name: '水光槍', qty: 3 }, { name: '酷捷', qty: 1 }, { name: '腋下 腮鬍 鬍子 除毛', qty: 6 },
        { name: '大小腿，上下背部，臉，胸、腹除毛', qty: 5 }, { name: '私密處 (女*1，男*2)', qty: 6 }, { name: '猛健樂', qty: 9 }, { name: '矽谷', qty: 2 }] },
    trainingTomorrow: { rest: false, dayType: '高碳日', coachNote: '', items: [
      { name: '六角槓深蹲', sets: 3, reps: '6', weight: 160, last: '160kg × 8' }, { name: '單腳大腿前踢', sets: 3, reps: '8', weight: 75, last: '75kg × 8' },
      { name: '15度臥推（啞鈴）', sets: 3, reps: '6', weight: 40.82, last: '單邊 45.36kg × 8' }] },
    upcomingAppts: [
      { date: add(date, 2), start: '09:30', end: '10:30', customer: '大林團', service: '肉毒', location: '大林' },
      { date: add(date, 3), start: '19:30', end: '20:30', customer: 'Genie', service: '肉毒', location: '公司' },
      { date: add(date, 10), start: '19:30', end: '21:00', customer: '北斗新客', service: '鳳凰臉', location: '' },
    ],
    briefText: '今天 8 位預約，下午 3 點有一小時空檔，第 4 餐別拖。教練把碳水降到 230g，記得回他。NVIDIA 昨晚漲 3.7%，美股部位小賺。',
  };
};

// 示範：行事曆一段期間
window.demoCalendarRange = function (from, to) {
  const add = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const out = [];
  for (let d = from, i = 0; d <= to; d = add(d, 1), i++) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay();
    if (wd >= 1 && wd <= 5) out.push({ id: 'sh' + i, calendarId: 'shift', date: d, start: '12:00', end: '20:00', title: '上班 · ' + (wd % 2 ? '馥也' : '晨悅'), source: 'shift', editable: false, allDay: false, location: '' });
    if (wd === 1 || wd === 4) out.push({ id: 'tr' + i, calendarId: 'demo', date: d, start: '08:30', end: '09:45', title: '訓練', source: 'calendar', editable: true, allDay: false, location: '健身房' });
    if (i === 3) out.push({ id: 'c' + i, calendarId: 'demo', date: d, start: '20:30', end: '21:00', title: '跟教練視訊 check-in', source: 'calendar', editable: true, allDay: false, location: '' });
    if (i === 2 || i === 3 || i === 10) out.push({ id: 'ap' + i, calendarId: 'clinic', date: d, start: i === 2 ? '09:30' : '19:30', end: i === 2 ? '10:30' : '20:30', title: i === 2 ? '大林團 · 肉毒' : i === 3 ? 'Genie · 肉毒' : '北斗新客 · 鳳凰臉', source: 'appt', editable: false, allDay: false, location: i === 2 ? '大林' : '' });
    out.push(wd === 0 ? { id: 'tr' + i + 'r', calendarId: 'healthbank', date: d, start: '', end: '', title: '休息日', source: 'train', rest: true, editable: false, allDay: true, location: '' }
      : { id: 'tr' + i + 'h', calendarId: 'healthbank', date: d, start: '', end: '', title: '訓練 · 9 個動作（滑輪下拉、槓鈴划船、單臂划船…）', source: 'train', editable: false, allDay: true, location: i % 3 ? '高碳日' : '低碳日' });
    if (i === 9) out.push({ id: 'a' + i, calendarId: 'demo', date: d, start: '', end: '', title: '醫美年會', source: 'calendar', editable: true, allDay: true, location: '台北國際會議中心' });
  }
  return out.sort((a, b) => (a.date + (a.start || '00:00')).localeCompare(b.date + (b.start || '00:00')));
};

// 示範：待辦
window.demoTodos = function () {
  const add = n => { const t = new Date(Date.now() + 8 * 3600e3); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  return [
    { id: 't1', title: '回覆玻尿酸報價', due: add(-1), time: '', remind: true, notes: '', done: false },
    { id: 't2', title: '訂備賽比基尼褲', due: add(0), time: '13:00', remind: true, notes: '', done: false },
    { id: 't3', title: '整理 11 月發票給會計師', due: add(0), time: '', remind: false, notes: '12/10 前', done: false },
    { id: 't4', title: '預約曬黑噴霧', due: add(5), time: '', remind: false, notes: '', done: false },
    { id: 't7', title: '繳診所管理費', due: add(10), time: '', remind: true, notes: '', done: false, repeat: 'monthly', anchorDay: Number(add(10).slice(8)) },
    { id: 't5', title: '研究新款音波設備', due: '', time: '', remind: false, notes: '', done: false },
    { id: 't6', title: '補 InBody 紀錄', due: add(-2), time: '', remind: false, notes: '', done: true, doneAt: Date.now() },
  ];
};
