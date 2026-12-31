const $ = (s, el = document) => el.querySelector(s);
const screen = $('#screen'), overlay = $('#overlay'), phone = $('#phone');
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (name, w, h = w, style = '') => `<img src="assets/${name}" alt="" width="${w}" height="${h}" style="${style}">`;

const state = { date: 'Today', custom: new Date(2025, 0, 10), loc: 'All', updated: 'Updated 2 min ago', signedOut: false, copilotFrom: 'home', current: '', reportFrom: 'reports', question: '', section: '', draft: { stars: 1, text: '' } };
let timers = [], direction = 'fade';
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

/* ---------- numbers ---------- */
const fmtDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const dateLabel = () => state.date === 'Custom' ? fmtDate(state.custom) : state.date;
const locLabel = () => state.loc === 'All' ? 'All Locations' : state.loc;

// Days are counted back from today (0 = today, 1 = yesterday).
const NOW = new Date();
const dayNo = d => Math.round((Date.UTC(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
const dayDate = k => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - k);
// How busy a day was compared with today. Yesterday is 23% below the 30-day average, as the Insights say.
const YESTERDAY = 0.74, rawDay = k => 1 + 0.1 * Math.sin(2.1 * k) + 0.12 * Math.sin(k / 20);
const span = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => from - i); // oldest first
const add = list => list.reduce((t, v) => t + v, 0);
const DAY_SCALE = (30 * YESTERDAY / 0.77 - 1 - YESTERDAY) / add(span(29, 2).map(rawDay));
const dayFactor = k => k === 0 ? 1 : k === 1 ? YESTERDAY : rawDay(k) * DAY_SCALE;
const monthDays = back => span(dayNo(new Date(NOW.getFullYear(), NOW.getMonth() - back, 1)), back ? dayNo(new Date(NOW.getFullYear(), NOW.getMonth() - back + 1, 0)) : 0);
const periodDays = () => ({ 'Today': [0], 'Yesterday': [1], 'Last 7 Days': span(6, 0), 'Last 30 Days': span(29, 0), 'Current Month': monthDays(0), 'Previous Month': monthDays(1), 'Custom': [dayNo(state.custom)] })[state.date];
const period = () => add(periodDays().map(dayFactor));

let at = null; // location being drawn when it is not the filter (Location Details)
const place = () => at || state.loc;
const share = () => place() === 'All' ? 1 : STORES.find(s => s[0] === place())[2] / TOTAL_SALES;
const factor = kind => (kind === 'stock' ? 1 : period()) * share();
// Splits a whole number between the locations without losing any to rounding.
function split(total, west) {
  if (place() === 'All') return total;
  const rest = TOTAL_SALES - STORES[0][2];
  const parts = STORES.map((s, i) => total * (!west ? s[2] / TOTAL_SALES : i ? (1 - west) * s[2] / rest : west));
  const whole = parts.map(Math.floor), left = total - add(whole);
  parts.map((p, i) => [p - whole[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => whole[i]++);
  return whole[STORES.findIndex(s => s[0] === place())];
}
const countOf = (total, west) => split(Math.round(total * period()), west && west / total);
const grouped = (v, dp) => v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const money = (v, dp = 2) => v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${grouped(v, dp)}`;
const kilo = v => v >= 1000 ? `$${(v / 1000).toFixed(2)}M` : `$${v.toFixed(1)}K`;
const count = v => grouped(v, 0);

/* ---------- shared pieces ---------- */
const status = (dark = false) => {
  const d = dark ? '-dark' : '';
  return `<div class="status ${dark ? 'dark' : ''}"><b>9:41</b>
    ${img(`signal${d}.svg`, 18, 10, 'right:69px;top:20.5px')}${img(`wifi${d}.svg`, 15.27, 10.97, 'right:48.73px;top:19px')}${img(`battery${d}.svg`, 26.98, 13, 'right:16px;top:18px')}</div>`;
};
const homebar = `<img class="homebar" src="assets/home-indicator.svg" alt="">`;
const bar = (title, back) => `<header class="bar">${back ? `<button data-go="${back}" data-dir="back" aria-label="Back">${img('chevron-left.svg', 24)}</button>` : ''}<span>${title}</span></header>`;
// The sparkles of the Copilot button, drawn separately from its circle so they can twinkle.
const ORB_STARS = '<svg class="stars-ic" viewBox="0 0 104 104" fill="none" stroke="#fff" stroke-width="1.67" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="s1" fill="#fff" d="M52.5833 38.25L54.462 43.1346C54.7675 43.9289 54.9203 44.3261 55.1578 44.6602C55.3684 44.9563 55.6271 45.215 55.9232 45.4255C56.2572 45.663 56.6544 45.8158 57.4487 46.1213L62.3333 48L57.4487 49.8787C56.6544 50.1842 56.2572 50.337 55.9232 50.5745C55.6271 50.785 55.3684 51.0437 55.1578 51.3398C54.9203 51.6739 54.7675 52.0711 54.462 52.8654L52.5833 57.75L50.7046 52.8654C50.3991 52.0711 50.2464 51.6739 50.0088 51.3398C49.7983 51.0437 49.5396 50.785 49.2435 50.5745C48.9094 50.337 48.5123 50.1842 47.7179 49.8787L42.8333 48L47.7179 46.1213C48.5123 45.8158 48.9094 45.663 49.2435 45.4255C49.5396 45.215 49.7983 44.9563 50.0088 44.6602C50.2464 44.3261 50.3991 43.9289 50.7046 43.1346L52.5833 38.25Z"/><path class="s2" d="M43.375 42.5833V37.1667M40.6667 39.875H46.0833"/><path class="s3" d="M43.375 58.8333V53.4167M40.6667 56.125H46.0833"/></svg>';
const nav = active => {
  const tab = (id, label) => `<button class="tab ${active === id ? 'on' : ''}" data-go="${id}" data-dir="fade">${img(`${id}${active === id ? '-active' : ''}.svg`, 24)}${label}</button>`;
  return `<nav class="nav"><div>${tab('home', 'Home')}${tab('reports', 'Reports')}</div>
    <button class="orb" data-go="copilot" aria-label="Copilot">${img('orb-nav.svg', 104)}${ORB_STARS}</button>
    <div>${tab('insights', 'Insights')}${tab('profile', 'Profile')}</div></nav>`;
};
const logo = style => `<div class="logo" style="${style}"><img class="i" src="assets/logo-icon.png" alt=""><div class="t"><span><img src="assets/logotype.png" alt="Posibolt"></span></div></div>`;
const locButton = () => `<button class="loc" data-act="loc">${locLabel()}${img('chevron-down.svg', 20)}</button>`;
const section = (title, tag, cls = '', id = '') => `<div class="sec ${cls}" ${id && `id="sec-${id}"`}><span>${title}</span>${tag ? `<button class="tag" data-act="date">${dateLabel()}${img('filter.svg', 20)}</button>` : ''}</div>`;
const metrics = (items, soft) => `<div class="metrics">${items.map(([label, v, kind, note]) => {
  const val = kind === 'count' ? count(countOf(...v)) : kind === 'basket' ? money(TOTAL_SALES * factor() / countOf(...TRANSACTIONS)) : kind ? money(v * factor(kind)) : v;
  return `<div class="metric enter ${soft ? 'soft' : ''} ${note ? 'peak' : ''}"><span>${label}</span><strong>${val}</strong>${note ? `<small>${note}</small>` : ''}</div>`;
}).join('')}</div>`;
const list = rows => `<div class="card list">${rows.map(([name, sub, val, go, low]) => {
  const tag = go ? 'button' : 'div';
  return `<${tag} class="row64" ${go ? `data-go="${go}" style="padding:0 0 0 12px"` : ''}><span class="${low ? 'low' : ''}"><b>${name}</b><span>${sub}</span></span><strong class="${low ? 'low' : ''}">${val}${go ? img('chevron-right-lg.svg', 28) : ''}</strong></${tag}>`;
}).join('')}</div>`;
const topProducts = () => list(TOP5.map(([n, q, west, price]) => { const sold = countOf(q, west); return [n, `${count(sold)} Sold`, sold * price]; })
  .sort((a, b) => b[2] - a[2]).map(([n, sold, v]) => [n, sold, money(v)]));

const change = (pct, good) => `<u class="${good ? 'up' : 'down'}">${pct > 0 ? '+' : ''}${pct}%</u>`;
const regionList = () => list(REGIONS.map(([n, stores, pct]) => [n, stores.join(', '), add(STORES.filter(s => stores.includes(s[0])).map(s => s[2])) * period(), pct])
  .sort((a, b) => b[2] - a[2]).map(([n, sub, v, pct]) => [n, sub, money(v) + change(pct, pct > 0)]));
const marginOf = ([, cost, retail]) => Math.round((1 - cost / retail) * 100);
const marginList = () => list([...MARGINS].sort((a, b) => marginOf(b) - marginOf(a)).map(m => [m[0], `${money(m[2] * factor('stock'), 0)} retail value`, marginOf(m) + '%']));
const deliveryList = () => {
  const mean = i => add(DELIVERY.map(d => d[i])) / DELIVERY.length;
  return list([['Average', mean(1), mean(2)], ...DELIVERY].map(([n, now, was]) => [n, `Was ${was.toFixed(1)} days`, `${now.toFixed(1)} days` + change(Math.round((now / was - 1) * 100), now < was)]));
};
const legendItem = ([name, pct, k, color], kind, cls = '') => `<div class="lg ${cls}"><i style="background:${color}"></i><b>${name}</b> <u>${pct}%</u><p>${kilo(k * factor(kind))}</p></div>`;
const seg = (file, inset) => { const [t, r, b, l] = inset; return `<div class="seg"><img src="assets/${file}.svg" alt="" style="top:${t}%;left:${l}%;width:${100 - r - l}%;height:${100 - t - b}%"></div>`; };
const FIVE = [['groceries', [0, 0, 9.55, 50]], ['beverages', [72.25, 20.61, 0, 50]], ['cloths', [0, 50, 58.5, 2.45]], ['frozen', [34.55, 66.16, 9.55, 0]], ['cleaning', [72.25, 50, 0, 20.61]]];
const fiveDonut = (prefix, items, kind) => `<div class="card pie spotlight"><div class="donut">${FIVE.map(([n, i]) => seg(prefix + n, i)).join('')}</div>
  <div class="legend" style="gap:6px"><div style="gap:12px">${items.slice(0, 3).map(i => legendItem(i, kind)).join('')}</div><div style="gap:12px">${items.slice(3).map(i => legendItem(i, kind)).join('')}</div></div></div>`;
// Round axis for a chart: five equal steps that fit the largest value.
function axis(max) {
  const unit = 10 ** Math.floor(Math.log10(max / 5)), step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * unit * 5 >= max) * unit;
  const label = v => v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : v >= 1000 ? +(v / 1000).toFixed(2) + 'K' : String(Math.round(v));
  return { top: step * 5, labels: [5, 4, 3, 2, 1, 0].map(n => label(n * step)) };
}
const monthBars = (value, returned) => [6, 5, 4, 3, 2, 1].map(back => {
  const f = add(monthDays(back).map(dayFactor)) * share();
  return [new Date(NOW.getFullYear(), NOW.getMonth() - back, 1).toLocaleDateString('en-US', { month: 'short' }), value * f, returned * f];
});
const barChart = (a, b, data) => {
  const { top, labels } = axis(Math.max(...data.map(d => d[1]))), px = v => (v / top * 141).toFixed(1);
  return `<div class="card chart enter" style="box-shadow:none"><div class="keys"><span>${img('bar-dot-1.svg', 8)}${a}</span><span>${img('bar-dot-2.svg', 8)}${b}</span></div>
    <div class="plot">${labels.map((t, i) => `<span class="y" style="top:${29 + i * 28.2}px">${t}</span>`).join('')}
    <div class="bars">${data.map(([m, x, y]) => `<div title="${m}: ${a} ${money(x, 0)}, ${b} ${money(y, 0)}"><i style="height:${px(x)}px"></i><i style="height:${px(y)}px"></i></div>`).join('')}</div>
    <div class="x" style="left:56px">${data.map(d => `<span style="width:28px;text-align:center">${d[0]}</span>`).join('')}</div></div></div>`;
};
const SERIES = [['Sales', '#2970ff', 'dot-sales'], ['Laybuy', '#009ffc', 'dot-laybuy'], ['Returns', '#4e5ba6', 'dot-returns']];
const HOURS = ['9-11AM', '11-1PM', '1-3PM', '3-5PM', '5-7PM', '7-9PM'];
// One point per hour for a single day, one per day for longer periods.
function chartData() {
  const days = periodDays(), hour = h => (h + 11) % 12 + 1 + (h < 12 ? ' AM' : ' PM');
  const short = (k, o) => dayDate(k).toLocaleDateString('en-US', o);
  const hourly = days.length === 1, n = hourly ? 12 : days.length, every = Math.ceil(n / 7);
  const values = HOURLY.map(row => hourly ? row.map(v => v * factor()) : days.map(k => add(row) * dayFactor(k) * share()));
  const names = hourly ? values[0].map((_, i) => `${hour(9 + i)} - ${hour(10 + i)}`) : days.map(k => short(k, { weekday: 'short', month: 'short', day: 'numeric' }));
  const x = i => 48 + 300 * (i + .5) / n, { top, labels } = axis(Math.max(...values.flat()));
  const ticks = hourly ? null : days.map((k, i) => i % every ? '' : `<span style="position:absolute;bottom:0;left:${x(i) - 48}px;transform:translateX(-50%)">${n <= 7 ? short(k, { weekday: 'short' }) : short(k, { month: 'short', day: 'numeric' })}</span>`).join('');
  return { values, names, labels, ticks, x, y: v => 173.5 - 162.5 * v / top, n };
}
const lineChart = () => {
  const c = chartData();
  return `<div class="card chart" style="box-shadow:none"><div class="keys">${SERIES.map(([n, , d]) => `<span>${img(d + '.svg', 8)}${n}</span>`).join('')}</div>
  <div class="plot lines">${c.labels.map((t, i) => { const y = 11 + 32.5 * i; return `<span class="y" style="top:${y}px">${t}</span><img class="grid" style="top:${y}px" src="assets/grid.svg" alt="">`; }).join('')}
  <svg class="s" width="348" height="200" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${c.values.map((v, i) => `<polyline stroke="${SERIES[i][1]}" points="${v.map((p, j) => `${c.x(j).toFixed(1)},${c.y(p).toFixed(1)}`).join(' ')}"/>`).join('')}</svg>
  <div class="x">${c.ticks || HOURS.map(h => `<span>${h}</span>`).join('')}</div>
  <div class="vl"></div>${SERIES.map(s => `<div class="pt" style="background:${s[1]}"></div>`).join('')}<div class="tip"></div></div></div>`;
};

const field = (id, label, icon, o = {}) => `<div class="field" id="f-${id}"><label for="${id}">${label}</label><div class="box">${img(icon, 20)}
  <input id="${id}" type="${o.type || 'text'}" value="${o.value || ''}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${o.placeholder || ''}">
  ${o.type === 'password' ? `<button type="button" data-act="eye" aria-label="Show or hide password">${img('eye.svg', 20)}</button>` : ''}${o.suffix ? `<span class="suffix">${o.suffix}</span>` : ''}</div><p class="err" role="alert"></p></div>`;
const notice = (title, text, action) => `<div class="abs center" style="top:50%;transform:translateY(calc(-50% + 9px))"><div class="okicon">${img('check-circle.svg', 24)}</div>
  <h2 style="font-size:16px;line-height:24px;font-weight:600">${title}</h2><p class="lead" style="margin:2px 0 24px;padding:0 16px">${text}</p>${action}</div>`;
const backToLogin = `<button class="link big" data-go="login" data-dir="back">${img('arrow-left.svg', 20)}Back to Login</button>`;

/* ---------- screens ---------- */
// need: height the content takes up; shorter screens (keyboard open, phone sideways) scroll.
const auth = (html, need) => `${status(true)}<div class="scroll"><div class="page" style="min-height:max(100%, ${need}px)">${html}</div></div>${homebar}`;
const main = (tab, html) => status() + html + nav(tab) + homebar;

const SCREENS = {
  splash: () => auth(`<img src="assets/splash-bg.png" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleY(-1)">${logo('position:absolute;left:119px;top:50%;margin-top:-21px')}`, 0),
  domain: () => auth(`${img('domain-art.svg', 255, 170, 'position:absolute;left:78.5px;top:131px')}
    <div class="abs center" style="top:319px"><h1 class="h1">Enter your Domain</h1><p class="lead">Enter your company domain to validate.</p></div>
    <form class="abs" style="top:440px" data-form="domain">${field('domain', 'Domain', 'globe.svg', { suffix: '.posibolt.com', placeholder: 'yourcompany' })}<button class="btn" style="margin-top:24px" disabled>Validate</button></form>`, 620),
  login: () => auth(`${img('login-art.svg', 305, 203, 'position:absolute;left:53.5px;top:99px')}
    <div class="abs center" style="top:319px"><h1 class="h1">Login to your Account</h1><p class="lead">Enter your username and password to login.</p></div>
    <form class="abs" style="top:449px" data-form="login">${field('user', 'Username or Email', 'mail.svg', { value: 'alexander@example.com' })}${field('pass', 'Password', 'lock.svg', { type: 'password' })}
    <button type="button" class="link" data-go="forgot" style="margin:20px 0 24px;display:block">Forgot password</button><button class="btn">Login</button></form>`, 750),
  forgot: () => auth(`<form class="abs" style="top:50%;transform:translateY(calc(-50% - 11px))" data-form="forgot"><div class="center" style="margin-bottom:55px"><h1 class="h1">Forgot Password</h1><p class="lead">Enter your email address and we will send you a link to reset your password.</p></div>
    ${field('email', 'Username or Email', 'mail.svg', { value: 'alexander@example.com' })}<button class="btn" style="margin-top:24px">Send Reset Link</button></form>`, 420),
  inbox: () => auth(notice('Check Your Inbox', 'We have sent the password reset instructions to the email address you have provided.', `<button class="link big" data-go="reset">Open Mail${img('external.svg', 20)}</button>`), 320),
  reset: () => auth(`<div class="abs center" style="top:288px"><h1 class="h1">Reset Your Password</h1><p class="lead" style="margin-top:12px">Enter a new password to secure your account.</p></div>
    <form class="abs" style="top:406px" data-form="reset">${field('new', 'New password', 'lock.svg', { type: 'password' })}${field('confirm', 'Confirm password', 'lock.svg', { type: 'password' })}<button class="btn" style="margin-top:24px">Set New Password</button>
    <div class="center" style="margin-top:28px">${backToLogin}</div></form>`, 740),
  changed: () => auth(notice('Password Changed Successfully', 'Password changed successfully. You can now log in to your account with the new password.', backToLogin), 320),

  home: () => main('home', `<header class="hello"><p>Good Morning</p><h1>Alexander</h1><div class="row"><span class="upd">${img('live-dot.svg', 10)}<span id="upd">${state.updated}</span></span>${locButton()}</div>
      <button class="refresh" data-act="refresh" aria-label="Refresh">${img('refresh.svg', 20)}</button></header>
    <div class="body" style="top:154px">${section('Sales Summary', true)}
    ${metrics([['Total Sales', TOTAL_SALES, 'money'], ['New Customers', CUSTOMERS, 'count'], ['Products Sold', UNITS, 'count'], ['Peak Hour Sales', HOURLY[0][PEAK_HOUR] + HOURLY[1][PEAK_HOUR], 'money', '(2 PM - 3PM)']], true)}
    ${section(`Sales By Sales Type (${dateLabel()})`)}${lineChart()}
    ${section('Sales By Category')}<div class="card pie"><div class="donut">${seg('cat-1', [40.63, 50, 0, 0])}${seg('cat-2', [0, 0, 0, 50])}${seg('cat-3', [13.55, 67.46, 54.78, .89])}${seg('cat-4', [0, 50, 68.59, 15.77])}</div>
      <div class="legend" style="width:203px"><div style="gap:8px">${SALES_CATEGORIES.slice(0, 2).map(c => legendItem(c, '', 'mid')).join('')}</div><div style="gap:8px">${SALES_CATEGORIES.slice(2).map(c => legendItem(c, '', 'mid')).join('')}</div></div></div>
    ${section('Top 5 Selling Products')}${topProducts()}
    ${section('Location Performance')}${list(STORES.map(([n, c, v], i) => [n, c, money(v * period()), 'store/' + i]).filter(s => state.loc === 'All' || s[0] === state.loc))}</div>`),

  store: i => {
    const [name, city, , type] = STORES[i] || STORES[0];
    at = name;
    return main('reports', `${bar('Location Details', 'home')}<div class="shead"><h2>${name}</h2><p>${type || city}</p></div>
      <div class="body" style="top:176px">${section('Sales Summary', true, 't16')}<div style="height:8px"></div>
      ${metrics(REPORTS.sales.metrics, true)}
      ${section('Top 5 Selling Products')}${topProducts()}</div>`);
  },
  reports: () => main('reports', `${bar('Reports')}<div class="body" style="padding-top:24px">${Object.entries(REPORTS).map(([k, r]) =>
    `<button class="rcard" data-go="report/${k}"><i class="tile" style="background:${r.tint}">${img(r.icon + '.svg', 20)}</i><span><b>${r.title}</b>${r.card}</span><img class="go" src="assets/arrow-right.svg" alt="" width="24" height="24"></button>`).join('')}</div>`),
  report: key => {
    const r = REPORTS[key] || REPORTS.sales;
    const extra = {
      sales: () => `${section('Payment Type Breakdown')}<div class="card pie" style="justify-content:flex-start;gap:24px"><div class="donut">${img('pay-donut.svg', 120)}</div>
        <div style="display:grid;grid-template-columns:76px auto;gap:8px 12px">${[['Cash', 35, 28.6, '#717bbc'], ['Card', 28, 22.8, '#8098f9'], ['UPI', 22, 17.9, '#65d8fe'], ['Other', 15, 12.4, '#a4a7ae']].map(i => legendItem(i, '', 'mid')).join('')}</div></div>
        ${state.loc === 'All' ? section('Sales by Region (vs Last Year)', false, '', 'region') + regionList() : ''}
        ${section('Sales vs Returns (Last 6 Months)')}${barChart('Sales', 'Returns', monthBars(TOTAL_SALES, add(HOURLY[2])))}`,
      purchase: () => `${section('Top 5 Purchase by Category')}${fiveDonut('pseg-', [['Groceries', 40, 15.5, '#fdb022'], ['Beverages', 10, 3.9, '#f97066'], ['Accessories', 20, 7.7, '#b771bc'], ['Frozen', 20, 7.7, '#47cd89'], ['Cleaning', 10, 3.9, '#717bbc']])}
        ${section('Purchases vs Returns (Last 6 Months)')}${barChart('Purchase', 'Returns', monthBars(PURCHASES, PURCHASE_RETURNS))}
        ${section('Delivery Time (vs Last Quarter)', false, '', 'delivery')}${deliveryList()}
        ${section('Top 10 Suppliers by Value')}${list(SUPPLIERS.map(([n, q, v]) => [n, countOf(q), v * factor()]).filter(s => s[1]).sort((a, b) => b[2] - a[2]).map(([n, q, v]) => [n, `${count(q)} Order${q === 1 ? '' : 's'}`, money(v)]))}`,
      stock: () => `${section('Top 5 Product By Value')}${fiveDonut('seg-', [['Groceries', 40, 10.8, '#fdb022'], ['Beverages', 10, 2.7, '#f97066'], ['Accessories', 20, 5.4, '#b771bc'], ['Frozen', 20, 5.4, '#47cd89'], ['Cleaning', 10, 2.7, '#717bbc']], 'stock')}
        ${section('Margin by Category', false, '', 'margin')}${marginList()}
        ${section('Top 10 Products by Units Sold')}${list(STOCK10.map(([n, q, left, west], i) => [n, countOf(q, west), `<em>${split(left)} left</em>`, '', i < 3]).sort((a, b) => b[1] - a[1]).map(([n, q, ...rest]) => [n, `${count(q)} Sold`, ...rest]))}`,
      accounting: () => `${section('Top 5 Account Payables')}${list(PAYABLES.map(([n, c, v]) => [n, c, money(v * factor('stock'), 0)]))}
        ${section('Top 5 Account Receivables')}${list(RECEIVABLES.map(([n, c, v]) => [n, c, money(v * factor('stock'), 0)]))}`
    }[REPORTS[key] ? key : 'sales'];
    return main('reports', `${bar('Reports', state.reportFrom)}<div class="rhead"><div><h2>${r.title}</h2>${locButton()}</div><p>${r.sub}</p></div>
      <div class="body" style="top:179px">${section(r.summary, true)}${metrics(r.metrics)}${extra()}</div>`);
  },
  insights: () => main('insights', `${bar('Insights')}<div class="body" style="padding-top:16px">${INSIGHTS.map(([ic, bg, t, b, act, to]) =>
    `<button class="icard" ${to.report ? `data-act="evidence" data-v="${to.report}/${to.section}"` : `data-act="askabout" data-v="${to.ask}"`}><i class="tile" style="background:${bg}">${img(ic + '.svg', 18)}</i><div><h3>${t}</h3><p>${b}</p>${act ? `<p class="act">${img('alert-circle.svg', 16)}${act}</p>` : ''}<p class="to">${to.report ? `View ${REPORTS[to.report].title} report` : 'Ask Copilot'}<img src="assets/chevron-right.svg" alt="" width="16" height="16"></p></div></button>`).join('')}</div>`),
  profile: () => {
    const row = (icon, bg, label, attr) => `<button class="prow" ${attr}><i class="tile" style="background:${bg}">${img(icon + '.svg', 20)}</i><span>${label}</span>${img('chevron-right.svg', 24)}</button>`;
    return main('profile', `${bar('Profile')}<div class="body" style="padding-top:19px"><div class="card me"><span class="av">A</span><div><b>Alexander Steve</b><span>Location Manager</span></div></div>
      <div class="card" style="margin-top:16px;overflow:hidden">${row('headphones', '#fafafa', 'Help & Feedback', 'data-go="help"')}${row('help', '#f5fbee', 'FAQ', 'data-go="faq"')}${row('phone-01', '#eff4ff', 'About App', 'data-go="about"')}${row('logout', '#fef3f2', 'Logout', 'data-act="logout"')}</div></div><p class="ver">Version 10.0</p>`);
  },
  help: () => {
    const card = (icon, t, s, act) => `<button class="hcard" data-act="${act}"><i class="tile" style="background:#cbf8fe">${img(icon + '.svg', 20)}</i><span><b>${t}</b>${s}</span></button>`;
    return main('profile', `${bar('Help & Feedback', 'profile')}<div class="body" style="padding-top:34px">${card('mail-tile', 'Email', 'support @ posibolt.com', 'outside')}${card('phone', 'Call Us', '+91 9256929292', 'outside')}${card('message', 'Feedback', '', 'feedback')}</div><p class="ver">Version 10.0</p>`);
  },
  about: () => main('profile', `${bar('About App', 'profile')}<div class="body center" style="font-size:12px;line-height:18px;color:var(--g600);padding:34px 16px 0">${logo('margin:0 0 0 103px;text-align:left')}
    <p style="margin-top:23px">PosX Pilot is a mobile-first business intelligence app designed to help retailers monitor performance, uncover insights, and take action in real time. Built for business owners, managers, and field teams, the app brings together live KPIs, multi-Location visibility, and AI-powered Copilot insights into one simple, intuitive experience</p>
    <p class="links" style="margin-top:24px;color:var(--brand-700);display:flex;justify-content:center;gap:8px"><button data-act="outside">Terms &amp; Conditions</button><i style="width:1px;background:var(--g200)"></i><button data-act="outside">Privacy Policy</button></p></div><p class="ver">Version 10.0</p>`),
  faq: () => main('profile', `${bar('FAQ', 'profile')}<div class="body" style="padding-top:22px">${FAQS.map(([q, a]) => `<article class="qa"><i>${img('heart.svg', 20)}</i><h3>${q}</h3><p>${a}</p></article>`).join('')}</div>`),
  copilot: () => '' // the chat itself is the Posibolt chatbot (chatbot/), connected in copilot.js
};

/* ---------- navigation ---------- */
const route = () => { const [name, arg] = (location.hash.slice(1) || 'splash').split('/'); return SCREENS[name] ? { name, arg } : { name: 'splash' }; };
const PUBLIC = ['splash', 'domain', 'login', 'forgot', 'inbox', 'reset', 'changed'];
const scrolls = {}; // where each screen was scrolled to, for going back
function go(to, dir = 'fwd') { direction = dir; if (location.hash.slice(1) === to) render(); else location.hash = to; }
let shown = null;
function render(keep = false) {
  const { name, arg } = route(), path = arg ? `${name}/${arg}` : name;
  if (state.signedOut && !PUBLIC.includes(name)) { direction = 'fade'; return location.replace('#login'); }
  if (shown && $('.body')) scrolls[shown] = $('.body').scrollTop;
  const scroll = keep || direction === 'back' ? scrolls[path] || 0 : 0;
  if (!keep) {
    timers.forEach(clearTimeout); timers = []; closeOverlay();
    if (name === 'copilot' && shown && shown !== 'copilot' && !PUBLIC.includes(shown)) state.copilotFrom = shown;
    if (name === 'report' && direction !== 'back') state.reportFrom = shown === 'insights' ? 'insights' : 'reports';
    if (name === 'splash') later(() => { direction = 'fade'; location.replace('#domain'); }, 1800);
  }
  at = null;
  screen.innerHTML = `<div class="view ${keep ? '' : direction} ${name}">${SCREENS[name](arg)}</div>`;
  if ($('.body')) $('.body').scrollTop = scroll;
  if (!keep && state.section) { const el = $('#sec-' + state.section); state.section = ''; if (el) $('.body').scrollTop = el.offsetTop - 20; }
  if (!keep) spotlight();
  if ($('.lines')) bindChart($('.lines'));
  shown = path; direction = 'back'; // browser back/forward arrives without go()
  if (!PUBLIC.includes(name) && name !== 'copilot') state.current = path;
  if (!keep) showCopilot(name);
}
addEventListener('hashchange', () => render());

// Donut intro from Figma: each segment is highlighted in turn, once.
function spotlight() {
  const card = $('.spotlight');
  if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const segs = [...card.querySelectorAll('.seg')], keys = [...card.querySelectorAll('.lg')], order = [0, 1, 3, 4, 2];
    const run = (els, dim, grow) => els.forEach((el, i) => order.forEach((n, turn) => el.animate(
      n === i ? [{ transform: 'scale(1)' }, { transform: `scale(${grow})`, offset: .31 }, { transform: `scale(${grow})`, offset: .75 }, { transform: 'scale(1)' }]
        : [{ opacity: 1 }, { opacity: dim, offset: .31 }, { opacity: dim, offset: .75 }, { opacity: 1 }], { delay: turn * 900, duration: 800, easing: 'ease-out' })));
    run(segs, .35, 1.08); run(keys, .5, 1.02);
  }, { threshold: .6 });
  io.observe(card);
}

function bindChart(plot) {
  const vl = $('.vl', plot), tip = $('.tip', plot), pts = [...plot.querySelectorAll('.pt')];
  const hide = () => [vl, tip, ...pts].forEach(e => e.style.display = 'none');
  const c = chartData();
  const show = ev => {
    const r = plot.getBoundingClientRect(), at = (ev.clientX - r.left) * plot.offsetWidth / r.width;
    const i = Math.min(c.n - 1, Math.max(0, Math.floor((at - 48) / 300 * c.n))), x = c.x(i);
    [vl, tip, ...pts].forEach(e => e.style.display = 'block');
    vl.style.left = x + 'px';
    pts.forEach((p, s) => { p.style.left = x + 'px'; p.style.top = c.y(c.values[s][i]) + 'px'; });
    tip.innerHTML = `<small>${c.names[i]}</small>` + SERIES.map((s, j) => `${s[0]} : ${money(c.values[j][i], 0)}`).join('<br>');
    tip.style.top = '4px';
    tip.style.left = (x > 200 ? x - tip.offsetWidth - 10 : x + 10) + 'px';
  };
  plot.onpointermove = show; plot.onpointerdown = show; plot.onpointerleave = hide;
}

/* ---------- overlays ---------- */
let opener = null;
function openOverlay(html, dim = true) {
  if (!overlay.classList.contains('open')) opener = document.activeElement;
  overlay.innerHTML = `<div class="scrim ${dim ? 'dim' : ''}" data-act="close"></div>${html}`;
  overlay.classList.add('open');
  screen.inert = $('#bot').inert = true; // keeps keyboard focus inside the pop-up
  $('button, input, textarea', overlay)?.focus({ preventScroll: true, focusVisible: false });
}
function closeOverlay() { overlay.classList.remove('open'); overlay.innerHTML = ''; screen.inert = $('#bot').inert = false; if (opener?.isConnected) opener.focus({ preventScroll: true }); opener = null; }
function menu(anchor, items, current, act, width, height, align) {
  const p = phone.getBoundingClientRect(), a = anchor.getBoundingClientRect(), s = p.width / phone.offsetWidth;
  const left = align === 'right' ? (a.right - p.left) / s - width : (a.left - p.left) / s;
  const top = Math.min((a.bottom - p.top) / s + 4, phone.offsetHeight - height - 20);
  openOverlay(`<div class="menu" role="menu" style="left:${Math.min(left, 412 - width - 16)}px;top:${top}px;width:${width}px;max-height:${height}px">${items.map(i =>
    `<button role="menuitemradio" aria-checked="${i === current}" class="${i === current ? 'on' : ''}" data-act="${act}" data-v="${i}">${i}${i === current ? img('check.svg', 20) : ''}</button>`).join('')}</div>`, false);
}
let cal;
function calendar() {
  const y = cal.view.getFullYear(), m = cal.view.getMonth(), first = new Date(y, m, 1 - (new Date(y, m, 1).getDay() + 6) % 7);
  const same = (a, b) => a.toDateString() === b.toDateString(), now = new Date();
  const cells = Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  openOverlay(`<div class="cal" role="dialog" aria-label="Choose a date"><div class="c"><div class="mon"><button data-act="month" data-v="-1" aria-label="Previous month">${img('cal-left.svg', 20)}</button>${cal.view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}<button data-act="month" data-v="1" aria-label="Next month" ${new Date(y, m + 1, 1) > now ? 'disabled' : ''}>${img('cal-right.svg', 20)}</button></div>
    <div class="ctl"><div>${fmtDate(cal.sel)}</div><button class="btn white sm" data-act="calnow">Today</button></div>
    <div class="days">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span>${d}</span>`).join('')}${cells.map(d => `<button ${d > now ? 'disabled' : ''} data-act="day" data-v="${d.getFullYear()}-${d.getMonth()}-${d.getDate()}" class="${d.getMonth() === m ? '' : 'off'} ${same(d, now) ? 'now' : ''} ${same(d, cal.sel) ? 'sel' : ''}">${d.getDate()}${same(d, now) && !same(d, cal.sel) ? img('cal-dot.svg', 5) : ''}</button>`).join('')}</div></div>
    <div class="ft"><button class="btn white sm" data-act="close">Cancel</button><button class="btn sm" data-act="apply">Apply</button></div></div>`);
}
const starRow = n => [1, 2, 3, 4, 5].map(i => `<button data-act="star" data-v="${i}" aria-label="${i} star${i > 1 ? 's' : ''}" aria-pressed="${i <= n}">${img(i <= n ? 'star-filled.svg' : 'star-empty.svg', 50)}</button>`).join('');
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2200); }

/* ---------- events ---------- */
const ACTIONS = {
  close: closeOverlay,
  loc: el => menu(el, ['All', ...STORES.map(s => s[0])], state.loc, 'setloc', 186, 274, 'left'),
  date: el => menu(el, PERIODS, state.date, 'setdate', 167, 318, 'right'),
  setloc: el => { state.loc = el.dataset.v; closeOverlay(); render(true); },
  setdate: el => {
    if (el.dataset.v === 'Custom') { cal = { sel: state.custom, view: new Date(state.custom) }; closeOverlay(); return calendar(); }
    state.date = el.dataset.v; closeOverlay(); render(true);
  },
  month: el => { const v = el.dataset.v; cal.view = new Date(cal.view.getFullYear(), cal.view.getMonth() + +v, 1); calendar(); $(`.cal [data-act=month][data-v="${v}"]:not(:disabled)`)?.focus(); },
  day: el => { cal.sel = new Date(...el.dataset.v.split('-').map(Number)); cal.view = new Date(cal.sel); calendar(); $('.cal .sel').focus(); },
  calnow: () => { cal.sel = new Date(); cal.view = new Date(); calendar(); },
  apply: () => { state.custom = cal.sel; state.date = 'Custom'; closeOverlay(); render(true); },
  refresh: el => { el.classList.add('spin'); later(() => { state.updated = 'Updated just now'; render(true); }, 900); },
  logout: () => openOverlay(`<div class="modal" role="dialog" aria-label="Logout"><span class="ic">${img('logout-modal.svg', 24)}</span><button class="x" data-act="close" aria-label="Close">${img('x.svg', 24)}</button><h2>Logout</h2><p>Are you sure you want to logout?</p><button class="btn red" data-act="signout">Logout</button><button class="btn white" data-act="close">Cancel</button></div>`),
  signout: () => {
    Object.assign(state, { signedOut: true, date: 'Today', loc: 'All', updated: 'Updated 2 min ago', current: '', draft: { stars: 1, text: '' } });
    for (const k in scrolls) delete scrolls[k];
    copilot.clear();
    go('splash', 'fade');
  },
  feedback: () => openOverlay(`<div class="sheet" role="dialog" aria-label="Share your feedback">${img('grabber.svg', 48, 5, 'position:absolute;left:182px;top:8px')}<h2>Share your feedback</h2><p>PosX Pilot is a mobile app that helps you</p><div class="stars">${starRow(state.draft.stars)}</div><label for="msg">Comments (Optional)</label><textarea id="msg" placeholder="Enter your message..">${esc(state.draft.text)}</textarea><button class="btn" data-act="sendfeedback">Submit Feedback</button></div>`),
  star: el => { const n = state.draft.stars = +el.dataset.v; $('.stars').innerHTML = starRow(n); $(`.stars [data-v="${n}"]`).focus(); },
  sendfeedback: () => { state.draft = { stars: 1, text: '' }; closeOverlay(); toast('Thanks for your feedback'); },
  eye: el => { const i = $('input', el.parentNode); i.type = i.type === 'password' ? 'text' : 'password'; i.focus(); },
  // Opens a report at the figures behind an insight. Insights cover all locations.
  evidence: el => { const [report, at] = el.dataset.v.split('/'); state.section = at; state.loc = 'All'; go('report/' + report); },
  askabout: el => { state.question = el.dataset.v; go('copilot'); },
  leavechat: () => go(state.copilotFrom, 'back'),
  outside: () => toast('Opens outside the app – not part of this prototype')
};
phone.addEventListener('click', e => {
  const el = e.target.closest('[data-go],[data-act]');
  if (!el) return;
  if (el.dataset.act) ACTIONS[el.dataset.act](el);
  else go(el.dataset.go, el.dataset.dir);
});
addEventListener('keydown', e => {
  if (e.key === 'Tab' && overlay.classList.contains('open')) {
    const all = [...overlay.querySelectorAll('button:not(:disabled), textarea')], first = all[0], last = all[all.length - 1], at = document.activeElement;
    if (!overlay.contains(at) || at === (e.shiftKey ? first : last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  }
  if (e.key === 'Escape' && overlay.classList.contains('open')) closeOverlay();
});

const fail = (id, msg) => { const f = $('#f-' + id); f.classList.add('bad'); $('.err', f).textContent = msg; $('input', f).focus(); };
const signIn = () => { state.signedOut = false; copilot.clear(); go('home'); };
const FORMS = {
  domain: () => {
    const name = $('#domain').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\.posibolt\.com\/?$/, '');
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) return fail('domain', 'Use only letters, numbers and hyphens, for example “my-shop”.');
    go('login');
  },
  login: () => !$('#user').value.trim() ? fail('user', 'Enter your username or email.') : !$('#pass').value ? fail('pass', 'Enter your password. Any value works in this prototype.') : signIn(),
  forgot: () => /^\S+@\S+\.\S+$/.test($('#email').value) ? go('inbox') : fail('email', 'Enter a valid email address.'),
  reset: () => !$('#new').value ? fail('new', 'Enter a new password.') : $('#new').value !== $('#confirm').value ? fail('confirm', 'The passwords do not match.') : go('changed')
};
phone.addEventListener('submit', e => { if (!e.target.dataset.form) return; e.preventDefault(); FORMS[e.target.dataset.form](); });
phone.addEventListener('input', e => {
  e.target.closest('.field')?.classList.remove('bad');
  if (e.target.id === 'domain') $('.btn', e.target.form).disabled = !e.target.value.trim();
  if (e.target.id === 'msg') state.draft.text = e.target.value;
});
/* ---------- fit the phone to the window ---------- */
// visualViewport is the part of the screen the on-screen keyboard leaves free.
function resize() {
  const vv = window.visualViewport;
  if (vv && vv.scale > 1.01) return; // pinch-zoomed
  const w = innerWidth, h = vv ? vv.height : innerHeight;
  const device = w < 500 || h < 500;
  const s = !device ? Math.min(1, (h - 40) / 917) : w < 500 ? w / 412 : 1;
  const height = device ? h / s : 917;
  document.body.classList.toggle('device', device);
  document.body.classList.toggle('short', height < 640);
  phone.style.height = height + 'px';
  phone.style.top = device ? (vv ? vv.offsetTop : 0) + 'px' : '50%';
  phone.style.transform = `translate(-50%, ${device ? 0 : '-50%'}) scale(${s})`;
  const el = document.activeElement;
  if (device && /INPUT|TEXTAREA/.test(el.tagName)) el.scrollIntoView({ block: 'center' });
}
addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
window.visualViewport?.addEventListener('scroll', resize);
resize();
const copilot = mountCopilot();
render();
