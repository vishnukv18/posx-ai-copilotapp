/*
 * Connects the Posibolt chatbot (chatbot/) to PosX Pilot.
 *
 * chatbot.js is the widget from the POSX project. This file is the "adapter" it asks for: which screen
 * the user is on, how to open the report behind an answer, and answers from Pilot's own sample figures (data.js), so the
 * chat and the reports always agree. Pilot is for reports only: it does not create records, explain POSX
 * tasks or open screens on request. Only small talk and talking to a person use the chatbot's mock backend.
 */
const BOT_NAME = 'Posi'; // placeholder name from the chatbot project, to be confirmed
const uidOf = p => p + '-' + Math.random().toString(36).slice(2, 9);

/* ---------- message helpers (same shapes as the chatbot's proposed API) ---------- */
const QUIET = { enabled: false, value: null };
const botMsg = (type, content, extra) => ({ id: uidOf('m'), role: 'bot', type, createdAt: new Date().toISOString(), locale: 'en', direction: 'ltr', content, actions: [], feedback: { enabled: true, value: null }, ...extra });
const say = (text, next) => botMsg('text', { text }, { feedback: QUIET, ...(next && { followUps: next }) });
const usd = amount => ({ kind: 'money', amount, currency: 'TENANT_DEFAULT' });
const qtyOf = (value, uom) => ({ kind: 'quantity', value, uom });
const pctOf = value => ({ kind: 'percent', value });
const plain = value => ({ kind: 'text', value });
const report = (key, sec) => ({ label: `Open ${REPORTS[key].title}`, route: `/pilot/report/${key}${sec ? '#' + sec : ''}` });
const card = (text, subtitle, rows, link, table) => botMsg('lookup', { text, subtitle, asOf: new Date().toISOString(), rows: rows.map(([label, value, values]) => ({ label, value, values })), link, table });

/* ---------- figures ---------- */
// Reads a figure for another date or location without changing the filters on screen.
function forView(date, loc, fn) {
  const was = [state.date, state.loc];
  [state.date, state.loc] = [date, loc];
  try { return fn(); } finally { [state.date, state.loc] = was; }
}
const figures = (date, loc) => forView(date, loc, () => {
  const days = periodDays(), f = factor();
  return {
    sales: TOTAL_SALES * f, before: TOTAL_SALES * share() * add(days.map(k => dayFactor(k + days.length))),
    transactions: countOf(...TRANSACTIONS), units: countOf(...UNITS), customers: countOf(...CUSTOMERS),
    ordinary: add(HOURLY[0]) * f, laybuy: add(HOURLY[1]) * f, returns: add(HOURLY[2]) * f,
    peak: (HOURLY[0][PEAK_HOUR] + HOURLY[1][PEAK_HOUR]) * f, single: days.length === 1, days: days.length
  };
});
const beforeLabel = (date, f) => date === 'Today' ? 'Yesterday' : f.single ? 'The day before' : `The ${f.days} days before`;
const pctWord = v => Math.abs(v * 100).toFixed(1).replace(/\.0$/, '') + '%';
const updown = v => (v < 0 ? 'down ' : 'up ') + pctWord(v);
const locName = l => l === 'All' ? 'All Locations' : l;

const PLACES = [[/west mall/, 'West Mall'], [/besto|kannur/, 'Besto Calicut'], [/sunrise|bangalore|bengaluru/, 'Sunrise Plaza'], [/oceanic/, 'Oceanic Center'], [/greenfield/, 'Greenfield Mart']];
const placesIn = t => PLACES.filter(([re]) => re.test(t)).map(p => p[1]);
const placeIn = t => placesIn(t)[0];
const dateIn = t => /yesterday/.test(t) ? 'Yesterday' : /\b(today|so far)\b/.test(t) ? 'Today' : /(last|past|this) (7 days|seven days|week)/.test(t) ? 'Last 7 Days'
  : /(last|past) (30|thirty) days/.test(t) ? 'Last 30 Days' : /(this|current) month/.test(t) ? 'Current Month' : /(last|previous) month/.test(t) ? 'Previous Month' : null;
const DATE_WORDS = /\b(today|yesterday|so far|((the|in the) )?(last|past|this|previous|current) (week|month|7 days|30 days))\b/gi;
const PLACE_WORDS = /\b(at |in )?(west mall|besto( calicut)?|kannur|sunrise( plaza)?|oceanic( center)?|greenfield( mart)?)\b/gi;

// Common words people mistype. Exact words, and real words that only look similar, are left alone.
const SPELL = ['yesterday', 'today', 'september', 'october', 'november', 'december', 'january', 'february', 'supplier', 'suppliers', 'purchase', 'purchases', 'location', 'locations', 'inventory', 'transactions', 'compare'];
const REAL = /^(supplie[sd]|purchased|compared)$/;
function editsBetween(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce((next, up, j) => { next.push(j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i); return next; }, []);
  return row[b.length];
}
const spell = w => w.length < 5 || SPELL.includes(w) || REAL.test(w) ? w : SPELL.find(k => editsBetween(w, k) <= (k === 'yesterday' ? 2 : 1)) || w;
// "in November" becomes "last month" when that is the month before this one. Single days, ranges and other years stay as typed.
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function monthWords(t) {
  if (/\b(last|next) year\b/.test(t)) return t;
  const named = t.match(new RegExp(`\\b(${MONTHS.join('|')})\\b`, 'g')) || [];
  if (named.length !== 1) return t;
  for (const back of [0, 1]) {
    const d = new Date(NOW.getFullYear(), NOW.getMonth() - back, 1), m = MONTHS[d.getMonth()];
    if (m !== named[0]) continue;
    const out = t.replace(new RegExp(`\\b(${m === 'may' ? 'in |for |during ' : '(?:in |for |during )?'})${m}( ${d.getFullYear()})?\\b`), back ? 'last month' : 'this month');
    return /\d|\b(last|this) (last|this) month/.test(out) ? t : out;
  }
  return t;
}
const tidy = text => monthWords(text.toLowerCase().replace(/[a-z]+/g, spell));

/* ---------- screen names ---------- */
const TITLES = { home: 'Home', reports: 'Reports', 'report/sales': 'Sales report', 'report/purchase': 'Purchase report', 'report/stock': 'Stock report', 'report/accounting': 'Accounting report', insights: 'Insights', profile: 'Profile', help: 'Help & Feedback', faq: 'FAQ', about: 'About App' };
const titleOf = path => path.startsWith('store/') ? STORES[path.slice(6)][0] : TITLES[path] || 'Home';

/* ---------- products ---------- */
const leftAt = loc => forView('Today', loc, () => STOCK10.map(([n, , left]) => [n, split(left)])); // units left, as in the Stock report
const GENERIC = /^(case|of|pack|carton|kg|l|frozen|the|a|an|our|how|much|is|price|stock|for|do|we|have|any|and|what|about|left|many|are|in|at|there|\d+)$/;
const wordsOf = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !GENERIC.test(w)).map(w => w.replace(/(ies|s)$/, ''));
function productAnswer(t) {
  if (/^price (check|change)|^stock (count|take|transfer|value|overview)/.test(t)) return null;
  const asked = t.match(/^(?:what(?:'s| is) the )?(?:price|stock|details?)(?: (?:of|for|about|on))? (.+)$|^how (?:much|many) (?:(?:is|are|of) (?:the |a )?)?(.+?)(?: do we have| (?:is |are )?left| (?:is |are )?in stock)$|^how much (?:is|are) (?:the |a )?(.+)$|^do we (?:have|sell|stock) (?:any )?(.+)$/);
  const loc = placeIn(t) || state.loc, words = wordsOf(t.replace(PLACE_WORDS, ' ')), hits = STOCK10.filter(([n]) => wordsOf(n).some(w => words.includes(w)));
  if (asked && !hits.length && !placeIn(t) && !/sale|value|report|product|item|tax|vat|returns?/.test(t)) return { list: [say(`I couldn't find "${asked.slice(1).find(Boolean).trim()}" in your products.`, ['Price of Basmati Rice', 'Show low stock items'])] };
  if (!hits.length || (!asked && words.length > 4)) return null;
  if (hits.length > 1) return { list: [say('Which one do you mean?', hits.slice(0, 4).map(p => 'Price of ' + p[0]))] };
  const [name, sold, , west] = hits[0], left = leftAt(loc).find(p => p[0] === name)[1], soldHere = forView('Today', loc, () => countOf(sold, west)), top = TOP5.find(p => p[0] === name);
  return { title: name, steps: ['Finding the product', 'Reading prices and stock'], list: [
    botMsg('lookup', { record: { type: 'Product', id: name, display: name, code: `Today · ${locName(loc)}` }, asOf: new Date().toISOString(), link: report('stock'),
      rows: [...(top ? [{ label: 'Price', value: usd(top[3]) }] : []), { label: 'In stock', value: qtyOf(left) }, { label: 'Sold today', value: qtyOf(soldHere) }] }),
    ...(top ? [] : [say('Its price isn\'t in this prototype\'s sample data.')])
  ] };
}

/* ---------- answers from Pilot's figures ---------- */
const tableAnswer = (q, title) => {
  const a = ANSWERS[q], [head, ...rows] = a.table;
  return { title, steps: ['Reading purchase records', 'Comparing Q1 2023, 2024 and 2025', 'Building the table'], list: [
    card(title, 'Q1, year by year', rows.map(([n, ...v]) => [n, plain(`${v[2]} in Q1 2025, ${v[3]}`), v.map(plain)]), report('purchase'), { columns: head }),
    botMsg('steps', { intro: 'What stands out:', steps: a.points.map(([text, detail]) => ({ text, detail })), outro: a.text }, { followUps: a.next })
  ] };
};
const NOT_HERE = what => ({ list: [say(`I don't have ${what} in this prototype's sample data, so I'd rather not guess.`, ['What needs my attention today?', 'Talk to a person'])] });

const REPORTS_ONLY = () => ({ list: [say('I can only help with your reports here: sales, purchases, stock and accounting. Try one of these:', ['How much did we sell today?', 'Show low stock items', 'How much do we owe suppliers?'])] });

function pilotAnswer(raw) {
  const t = tidy(raw).replace(/[’‘]/g, "'").replace(/[?.!,\s]+$/g, '').replace(/^(please|ok(ay)?|hey posi|posi|can you|could you),?\s+/, '')
    .replace(/^(open(?: up)?|go to|take me to|bring up) (the |my )?/, '').replace(/^(sales|purchase|stock|accounting) (report|screen|page)$/, '$1').trim(); // "open sales report" gets the figures
  const has = re => re.test(t), howTo = has(/^how (do|can|to|should) (i|we|you)\b|^how to\b/);
  for (const [q, title] of [[PROMPT_1, 'Procurement spend by supplier'], [PROMPT_2, 'Purchasing costs by category']]) if (raw.trim() === q) return tableAnswer(q, title);
  if (has(/procurement|q1/) && has(/supplier/)) return tableAnswer(PROMPT_1, 'Procurement spend by supplier');
  if (has(/q1/) && has(/categor|purchas/)) return tableAnswer(PROMPT_2, 'Purchasing costs by category');
  if (has(/full year/)) return NOT_HERE('a full-year purchase breakdown');
  if (howTo || has(/^(create|add|put|make|new|edit|change|update|delete|void|approve|transfer|print|reprint|undo) /)) return REPORTS_ONLY();

  const loc = placeIn(t) || (has(/all (locations|stores)/) ? 'All' : state.loc), date = dateIn(t) || state.date;
  const f = figures(date, loc), where = `${date === 'Custom' ? fmtDate(state.custom) : date} · ${locName(loc)}`, ch = f.sales / f.before - 1;
  const before = beforeLabel(date, f), low = before[0].toLowerCase() + before.slice(1);

  if (has(/\b(tomorrow|next (week|month|year)|forecast|predict)/)) return { list: [say('I can\'t forecast. I can show sales for today, yesterday, the last 7 or 30 days, this month or last month.', ['Sales in the last 7 days', 'Sales this month'])] };
  if (has(/\b(19|20)\d\d\b|\b(this|last) (year|quarter)\b|\b(january|february|march|april|june|july|august|september|october|november|december)\b|\bin may\b/)) return { list: [say('I can\'t look up that period. I can show today, yesterday, the last 7 or 30 days, this month or last month.', ['Sales in the last 30 days', 'Sales last month'])] };
  if (has(/\b(staff|cashier|employee|salesperson|sales ?person)s?\b/)) return NOT_HERE('sales by staff member');
  if (has(/customer (purchase )?history|best customers?|top customers?/)) return NOT_HERE('purchases by customer');
  if (has(/\bprofit\b/)) return NOT_HERE('net profit');
  if (has(/slow[- ]?(mov|sell)|worst sell|(not|n't) (selling|moving)|dead stock/)) return NOT_HERE('slow-moving products');
  if (has(/\b(tax|vat|gst)\b/)) return NOT_HERE('tax figures');
  if (has(/\b(cancel|void)/)) return NOT_HERE('cancelled or voided bills');
  if (has(/discount/)) return NOT_HERE('discount figures');
  if (has(/\b(cash|money|much) .*\b(till|drawer)\b|cash (in|on) hand/)) return NOT_HERE('the cash in each till');
  if (has(/^(remind|notify|alert) me\b|^(tell|let) me (know )?(when|if)\b|^set (up )?(a |an )?(reminder|alert)/)) return { list: [say('I can\'t set reminders or alerts. I can show what needs attention now.', ['What needs my attention today?', 'Show low stock items'])] };
  if (has(/^(e-?mail|whatsapp|share|export|download|send)\b|\b(as|to) (a |an )?(pdf|excel)\b/)) return { list: [say('I can\'t send or export reports. I can show the figures here.', ['Give me a summary', 'How much did we sell today?'])] };
  const places = placesIn(t);
  if (places.length > 1) {
    if (has(/stock|inventory|\bleft\b|margin|purchas|supplier|expense|payable|receivable|product|customer/)) return { list: [say('I can compare locations by sales and transactions only.', [`Compare ${places[0]} and ${places[1]}`])] };
    const day = has(/\btoday\b/) ? 'Today' : date, when = day === 'Custom' ? fmtDate(state.custom) : day;
    const rows = places.map(p => [p, figures(day, p)]).sort((a, b) => b[1].sales - a[1].sales), [[top, a], [low, b]] = [rows[0], rows[rows.length - 1]];
    return { title: 'Locations compared', steps: ['Reading the Sales report', `Comparing ${places.length} locations`], list: [
      card('Locations compared', when, rows.map(([p, g]) => [p, usd(g.sales), [usd(g.sales), qtyOf(g.transactions)]]), report('sales'), { columns: ['Location', 'Sales', 'Transactions'] }),
      say(`${top} sold ${money(a.sales - b.sales)} more than ${low}, which is ${pctWord(a.sales / b.sales - 1)} higher.`, [`How is ${top} doing?`, `How is ${low} doing?`])] };
  }
  if (has(/satisf|customer feedback/)) return { title: 'Customer satisfaction', steps: ['Reading customer feedback'], list: [say('Customer satisfaction scores improved by 12%, with positive feedback on the new product line. Scores by location or product are not in this prototype\'s sample data.', [CHIPS[1], CHIPS[0]])] };
  if (has(/what (should|do|can) i (do|look at|check)\b|what (next|now)|attention|urgent|priorit|anything (wrong|important)|unusual/)) {
    if (loc !== 'All') {
      const short = leftAt(loc).filter(p => p[1] <= 1).sort((a, b) => a[1] - b[1]), region = REGIONS.find(g => g[1].includes(loc)), kochi = STORES.find(s => s[0] === loc)[1] === 'Kochi';
      const steps = [
        short.length && { text: `${short.length} best seller${short.length === 1 ? ' is' : 's are'} ${short[0][1] ? '' : 'out of stock or '}almost out${short[0][1] ? ' of stock' : ''}.`, detail: short.slice(0, 4).map(([n, left]) => `${n}: ${left || 'none'} left`).join(' · ') + (short.length > 4 ? ` · and ${short.length - 4} more` : '') },
        { text: 'Sales dropped 23% yesterday compared to the daily average.', detail: 'Possible cause: low footfall or an inventory gap.' },
        kochi && { text: 'High discount usage was identified in the Kochi branch.', detail: 'Overall gross margin, for all locations, dropped by 3.1%.' },
        region[2] < 0 && { text: `Sales in the ${region[0]} region are down ${-region[2]}% on last year.`, detail: `${region[1].join(' and ')} together.` }
      ].filter(Boolean);
      return { title: 'Needs attention', steps: ['Checking stock levels', `Reading sales at ${loc}`, 'Putting the most urgent first'], list: [botMsg('steps', { intro: `Here is what needs attention at ${loc}, most urgent first:`, steps }, { followUps: [`Show low stock items at ${loc}`, `How is ${loc} doing?`] })] };
    }
    const out = STOCK10.filter(p => p[2] <= 2).map(p => p[0]);
    return { title: 'Needs attention', steps: ['Checking stock levels', 'Reading sales and margins', 'Putting the most urgent first'], list: [botMsg('steps', { intro: 'Here is what needs attention, most urgent first:', steps: [
      { text: `${out.length} best sellers are almost out of stock.`, detail: `${out.join(' · ')}: 2 left of each.` },
      { text: 'Sales dropped 23% yesterday compared to the daily average.', detail: 'Possible cause: low footfall or an inventory gap.' },
      { text: 'Overall gross margin dropped by 3.1%.', detail: 'High discount usage was identified in the Kochi branch.' },
      { text: 'Sales in the South region are down 2.4% on last year.', detail: 'Oceanic Center and Greenfield Mart, both in Kochi.' }
    ] }, { followUps: ['Show low stock items', CHIPS[1], CHIPS[0]] })] };
  }
  if (has(/margin|\bgp\b|profitab/)) return { title: 'Margin by category', steps: ['Reading cost and retail values', 'Ranking categories'], list: [
    card('Margin by category', 'All Locations', [...MARGINS].sort((a, b) => marginOf(a) - marginOf(b)).map(m => [m[0], pctOf(marginOf(m) / 100)]), report('stock', 'margin'), { columns: ['Category', 'Margin'] }),
    say('Beverages have the lowest margin at 42%, and Accessories the highest at 48%. Overall gross margin dropped by 3.1%, with high discount usage in the Kochi branch. Margins for single products are not in this prototype\'s sample data.', [PROMPT_2])] };
  if (has(/region|\b(north|south|east|kochi)\b|(biggest|highest|largest) (sales )?drop/)) return { title: 'Sales by region', steps: ['Reading sales by region', 'Comparing with last year'], list: [
    card('Sales by region', `${date} · change on last year`, REGIONS.map(([n, stores, pct]) => [n, plain(`${pct > 0 ? '+' : ''}${pct}%`), [usd(add(stores.map(s => figures(date, s).sales))), plain(`${pct > 0 ? '+' : ''}${pct}%`)]]), report('sales', 'region'), { columns: ['Region', 'Sales', 'Change'] }),
    say('The South region has the highest drop: Oceanic Center and Greenfield Mart, both in Kochi, are down 2.4% on last year. Changes for single locations are not in this prototype\'s sample data.', ['Which location is doing best?'])] };
  if (has(/deliver|lead time/)) return { title: 'Delivery times', steps: ['Reading supplier deliveries'], list: [
    card('Average delivery time', 'This quarter and last quarter, in days', DELIVERY.map(([n, now, was]) => [n, plain(`${now} days, was ${was}`), [qtyOf(now), qtyOf(was)]]), report('purchase', 'delivery'), { columns: ['Supplier', 'Now', 'Before'] }),
    say('Deliveries are 20% faster than last quarter: 4.0 days on average, down from 5.0.')] };
  if (has(/top suppliers by category/)) return { title: 'Top suppliers by category', steps: ['Reading the Purchase report', 'Finding the largest in each category'], list: [
    card('Top supplier in each category', 'Today', MARGINS.map(([c]) => SUPPLIERS.find(s => s[3] === c)).map(([n, , v, c]) => [c, plain(`${n}, ${money(v)}`), [plain(n), usd(v)]]), report('purchase'), { columns: ['Category', 'Supplier', 'Value'] }), say('Largest first within each category, from the Purchase report.', [PROMPT_2])] };
  if (!has(/(how many|number of|average) bills?\b/) && has(/payable|do we owe|we owe|overdue|bills?\b|(supplier|vendor) (balance|statement|account)|what does .*(supplier|vendor).* owe/)) return { title: 'Payables', steps: ['Reading the supplier ledger'], list: [
    card('Top 5 account payables', 'All Locations', PAYABLES.map(p => [p[0], usd(p[2])]), report('accounting'), { columns: ['Supplier', 'Amount'], ranked: true }), say(`Total payables are ${money(860000, 0)}. Due dates are not in this prototype's sample data.`, ['Who owes us money?'])] };
  if (has(/receivable|owes? us/)) return { title: 'Receivables', steps: ['Reading the customer ledger'], list: [card('Top 5 account receivables', 'All Locations', RECEIVABLES.map(p => [p[0], usd(p[2])]), report('accounting'), { columns: ['Customer', 'Amount'], ranked: true })] };
  if (has(/expir|best before/)) return NOT_HERE('batch expiry dates');
  if (has(/x report|shift report|last purchase|purchase history/)) return NOT_HERE('that record');
  if (has(/supplier|vendor/) && !has(/reliab|cheap/)) return { title: 'Top suppliers', steps: ['Reading the Purchase report', 'Ranking suppliers'], list: [
    card('Top suppliers by value', 'Today · All Locations', SUPPLIERS.slice(0, 5).map(s => [s[0], usd(s[2])]), report('purchase'), { columns: ['Supplier', 'Value'], ranked: true }), say(`${SUPPLIERS[0][0]} is the largest supplier today, with ${SUPPLIERS[0][1]} orders.`, ['Give top suppliers by category', 'Show delivery times'])] };
  if (has(/low (on )?stock|running (out|low)|out of stock|reorder|stock ?out/)) {
    const low5 = leftAt(loc).sort((a, b) => a[1] - b[1]).slice(0, 5), lowest = low5.filter(p => p[1] === low5[0][1]).length;
    return { title: 'Low stock', steps: ['Checking stock levels'], list: [
    card('Lowest stock among best sellers', locName(loc), low5.map(p => [p[0], qtyOf(p[1])]), report('stock'), { columns: ['Product', 'Left'] }), say(`${lowest === 1 ? 'The first one has' : `The first ${lowest} have`} ${low5[0][1] ? `only ${low5[0][1]}` : 'none'} left. Reorder levels are not in this prototype's sample data.`, ['Show top selling products'])] };
  }
  if (has(/top|best ?sell|most sold|popular/) && !has(/store|location|branch/)) {
    const rows = forView(date, loc, () => TOP5.map(([n, q, w, price]) => { const sold = countOf(q, w); return [n, sold, sold * price]; })).sort((a, b) => b[2] - a[2]);
    return { title: 'Top sellers', steps: ['Reading the Sales report', 'Ranking products'], list: [card('Top 5 selling products', where, rows.map(([n, s, v]) => [n, usd(v), [qtyOf(s), usd(v)]]), report('sales'), { columns: ['Product', 'Sold', 'Sales'] }), say(`${rows[0][0]} leads with ${money(rows[0][2])}.`, ['Show low stock items'])] };
  }
  const product = productAnswer(t);
  if (product) return product;
  if (has(/categor/) && has(/sales|sell|sold/)) return { title: 'Sales by category', steps: ['Reading sales by category'], list: [
    card('Sales by category', where, forView(date, loc, () => [...SALES_CATEGORIES].sort((a, b) => b[1] - a[1]).map(([n, pct, k]) => [n, plain(kilo(k * factor())), [plain(pct + '%'), plain(kilo(k * factor()))]])), { label: 'Open Home', route: '/pilot/home' }, { columns: ['Category', 'Share', 'Sales'] })] };
  if (has(/categor/)) return { title: 'Purchases by category', steps: ['Reading the Purchase report'], list: [say('I can show purchases or margins by category.', [PROMPT_2, CHIPS[0], 'Give top suppliers by category'])] };
  if (has(/(which|what|best|worst|top|compare|by) .*(store|location|branch|shop)|(store|location|branch)s? (ranking|performance|comparison)/)) {
    const ranked = STORES.map(s => [s[0], figures(date, s[0]).sales]).sort((a, b) => b[1] - a[1]);
    return { title: 'Sales by location', steps: ['Reading sales for 5 locations', 'Ranking'], list: [card('Sales by location', date, ranked.map(([n, v]) => [n, usd(v)]), { label: 'Open Home', route: '/pilot/home' }, { columns: ['Location', 'Sales'], ranked: true }), say(`${ranked[0][0]} has the most sales and ${ranked[4][0]} the least.`, [`How is ${ranked[0][0]} doing?`, CHIPS[2]])] };
  }
  if (has(/calicut/) && !placeIn(t)) return { list: [say('Which one do you mean?', ['How is West Mall doing?', 'How is Besto Calicut doing?'])] };
  if (has(/peak|busiest|busy hour/)) {
    if (has(/mean|definition|what is|what does/)) return { list: [say(`Peak Hour Sales is the total of the busiest single hour in the day, including laybuy. In this prototype that is 2 PM to 3 PM, with ${money(figures('Today', 'All').peak)} today.`)] };
    return { title: 'Peak hour', steps: ['Reading sales by hour'], list: [card('Peak hour', where, [['Busiest hour', plain('2 PM - 3 PM')], [f.single ? 'Sales in that hour' : 'Sales in that hour, all days', usd(f.peak)]], report('sales'))] };
  }
  if (has(/\b(returns?|refunds?|lay-?bu?y)\b/)) {
    if (has(/^what is (a )?lay-?bu?y$/)) return { list: [say('Laybuy is a sale the customer pays for in parts. Reports show it separately from ordinary sales.', ['Laybuy total today'])] };
    return { title: 'Sales by type', steps: ['Reading sales by type'], list: [card('Sales by type', where, [['Sales', usd(f.ordinary)], ['Laybuy', usd(f.laybuy)], ['Returns', usd(f.returns)]], report('sales'))] };
  }
  if (has(/sales/) && has(/purchas/)) {
    const bought = forView(date, loc, () => PURCHASES * factor());
    return { title: 'Sales and purchases', steps: ['Reading the Sales report', 'Reading the Purchase report'], list: [card('Sales and purchases', where, [['Total sales', usd(f.sales)], ['Total purchase', usd(bought)], ['Difference', usd(f.sales - bought)]], report('purchase'))] };
  }
  const compared = [card('Total sales', where, [['Total sales', usd(f.sales)], [before, usd(f.before)], ['Change', pctOf(ch)]], report('sales'))];
  if (has(/compar|\bvs\b|versus|why .*(sales|figures)|than (yesterday|last)|(sales|figures).*(down|up|drop|different)/)) {
    const d = /yesterday/.test(t) && !/^why did sales drop yesterday/.test(t) ? 'Today' : date, g = figures(d, loc), c = g.sales / g.before - 1, b = beforeLabel(d, g);
    return { title: 'Sales compared', steps: ['Reading the Sales report', `Comparing with ${b.toLowerCase()}`], list: [
      card('Sales compared', `${d} · ${locName(loc)}`, [[d, usd(g.sales)], [b, usd(g.before)], ['Change', pctOf(c)]], report('sales')),
      say(`Sales are ${updown(c)} on ${b[0].toLowerCase() + b.slice(1)}.${d === 'Today' ? ' Yesterday was 23% below the daily average. Possible cause: low footfall or an inventory gap.' : ''}`, ['What needs my attention today?', 'Which location is doing best?'])] };
  }
  if (has(/transaction|basket|receipts? count|(how many|number of|average) bills?\b/)) return { title: 'Transactions', steps: ['Reading the Sales report'], list: [card('Transactions', where, [['Transactions', qtyOf(f.transactions)], ['Average basket', usd(f.sales / f.transactions)]], report('sales'))] };
  if (has(/how many .*(customers|products|items|units)|new customers|customers (today|yesterday)|(products|units) sold/) && !has(/phone|contact|email/)) return { title: 'Customers and products', steps: ['Reading the Sales report'], list: [card('Customers and products', where, [['New customers', qtyOf(f.customers)], ['Products sold', qtyOf(f.units)]], report('sales'))] };
  if (has(/expense|income|\breceipts\b|\bpayments\b|accounting/) && !has(/laybuy|split/)) return { title: 'Accounting', steps: ['Reading the Accounting report'], list: [card('Accounting overview', where, forView(date, loc, () => REPORTS.accounting.metrics.map(([n, v]) => [n, usd(v * factor())])), report('accounting'))] };
  if (has(/purchases?|procurement|bought/) && !has(/order/)) return { title: 'Purchases', steps: ['Reading the Purchase report'], list: [card('Purchases', where, forView(date, loc, () => [['Total purchase', usd(PURCHASES * factor())], ['Returned to suppliers', usd(PURCHASE_RETURNS * factor())]]), report('purchase'))] };
  if (has(/(stock|inventory) (value|worth)|value of (the |our )?(stock|inventory)|how much (stock|inventory)|^stock$|^inventory$/)) return { title: 'Stock value', steps: ['Reading the Stock report'], list: [card('Stock overview', locName(loc), forView(date, loc, () => [['Inventory value', usd(27000 * factor('stock'))], ['Retail value', usd(49000 * factor('stock'))], ['Average margin', pctOf(.45)]]), report('stock'))] };
  if (has(/summar|brief me|briefing|overview|how('s| is| are) (we|business|the business|things|sales)( doing| going)?$|status update|read (me )?the numbers/)) return { title: 'Summary', steps: ['Reading today\'s figures', 'Comparing with the period before'], list: [
    card('Summary', where, [['Total sales', usd(f.sales)], [`Change on ${low}`, pctOf(ch)], ['New customers', qtyOf(f.customers)], ['Products sold', qtyOf(f.units)], ['Peak hour', plain('2 PM - 3 PM')], ['Average basket', usd(f.sales / f.transactions)]], report('sales')),
    say(`Sales are ${updown(ch)} on ${low}.`, ['What needs my attention today?', 'Show top selling products'])] };
  if (has(/\bsales?\b|\bsold\b|\bsell\b|revenue|takings|turnover|^total$|did (we|.+) make/) && !has(/void|person|discount|screen/) || (placeIn(t) && t.split(' ').length <= 7)) return { title: placeIn(t) || 'Total sales', steps: ['Reading the Sales report', `Filtering ${where}`], list: [...compared,
    say(`That's ${pctWord(ch)} ${ch < 0 ? 'less' : 'more'} than ${low}.`, loc === 'All' ? ['Which location is doing best?', 'Show top selling products'] : ['Which location is doing best?'])] };
  if (has(/what (can|do) you do|how can you help|^help( me)?$|capabilit/)) return { list: [say('I can explain your sales, stock, purchases and accounts, and compare periods and locations. I can also connect you to a person.', ['What needs my attention today?', 'How much did we sell today?', 'Show low stock items', 'Talk to a person'])] };
  return null;
}

/* ---------- backend: Pilot answers first, then the chatbot's mock backend ---------- */
function copilotApi() {
  const mock = PosxChatbotMockApi.create({ getRole: () => 'manager', assistantName: BOT_NAME }); // the sample user is a Location Manager
  const wait = (ms, signal) => new Promise((ok, no) => { const timer = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(timer); no(Object.assign(new Error('Aborted'), { name: 'AbortError' })); }); });
  const titled = {}, last = {}, asked = {}; // per conversation: already has a title; last Pilot question; was just asked "how are you" back
  // Small talk and asking for a person, in the words the mock backend knows.
  const CHAT = /^(مرحبا|السلام عليكم|أهلا|شكرا)|^(hi+|hello|hey+|hiya|yo|good (morning|afternoon|evening)|greetings|namaste|salaam|thanks|thank (you|u)|thx|ty|cheers|ok(ay)?|cool|great|nice|got it|alright|perfect|sorry|bye|goodbye|see you|that'?s all|nothing else|no,? thank(s| you)|i'?m done|who are you|what are you|(what'?s )?your name|are you (a )?(bot|robot|human|real|ai)|how are (you|u)|how'?s it going|what'?s up)\b|\b(human|real person|a person|live (agent|chat)|an agent|support (team|agent|person)|customer (care|support|service)|contact support)\b|useless|not helpful|wrong answer|frustrat/i;
  return {
    async sendMessage(req, o = {}) {
      const id = req.conversationId, typed = (req.text || '').trim(), text = [PROMPT_1, PROMPT_2].includes(typed) ? typed : tidy(typed);
      if (req.mode !== 'agent') {
        const follow = text.match(/^(?:and|what about|how about|same for)\s+(.+)$/i);
        // "what about yesterday", "and West Mall": the last question again, with that part changed
        const more = follow?.[1].toLowerCase(), change = more && !/product|supplier|margin|stock|sales/.test(more) && (dateIn(more) || placeIn(more));
        const again = change && last[id] && (dateIn(more) ? last[id].replace(DATE_WORDS, '') : last[id].replace(PLACE_WORDS, '')).replace(/[?.\s]+$/, '') + ' ' + more;
        const found = pilotAnswer(again || (follow ? follow[1] : text));
        if (found) {
          last[id] = again || text;
          const steps = found.steps || [];
          for (let i = 0; i < steps.length; i++) { o.onStatus?.({ steps: steps.slice(0, i + 1).map((s, j) => ({ text: s, state: j < i ? 'done' : 'running' })) }); await wait(550, o.signal); }
          if (steps.length) o.onStatus?.({ steps: steps.map(s => ({ text: s, state: 'done' })) });
          await wait(steps.length ? 250 : 700, o.signal);
          if (found.title && !titled[id]) { titled[id] = true; found.list[0].conversationTitle = found.title; }
          return found.list;
        }
      }
      if (req.mode !== 'agent' && !CHAT.test(text) && !(asked[id] && text.split(' ').length <= 6)) { await wait(700, o.signal); return REPORTS_ONLY().list; }
      asked[id] = /^(how are|how'?s it|what'?s up)/i.test(text);
      const list = await mock.sendMessage(req, o);
      // Replies that offer POSX help are reworded for reports.
      list.forEach(m => { if (m.content?.text) m.content.text = m.content.text.replace('I can explain screens and messages, look things up and help you create records.', 'I can explain the figures in your reports.'); });
      return list.some(m => m.type !== 'text' && m.type !== 'notice') ? REPORTS_ONLY().list : list;
    },
    sendAction: (req, o) => mock.sendAction(req, o),
    sendFeedback: r => mock.sendFeedback(r)
  };
}

/* ---------- starter questions per screen ---------- */
const STARTERS = {
  home: ['What needs my attention today?', CHIPS[1], CHIPS[2], 'Show top selling products'],
  'report/sales': ['How much did we sell today?', 'Show top selling products', 'What does Peak Hour Sales mean?', CHIPS[2]],
  'report/purchase': [PROMPT_1, 'Give top suppliers by category', 'Show delivery times'],
  'report/stock': [CHIPS[0], 'Show low stock items', 'What is our stock value?'],
  'report/accounting': ['How much do we owe suppliers?', 'Who owes us money?', 'Show accounting overview'],
  insights: ['What needs my attention today?', CHIPS[0], 'What is driving customer satisfaction?'],
  profile: ['What can you do?', 'Give me a summary', 'Talk to a person']
};
const startersFor = path => STARTERS[path] || (path.startsWith('store/') ? [`How is ${titleOf(path)} doing?`, `Top selling products at ${titleOf(path)}`, 'Which location is doing best?'] : /^(help|faq|about)$/.test(path) ? STARTERS.profile : STARTERS.home);

/* ---------- mount, and keeping the chat and the app in step ---------- */
function mountCopilot() {
  const under = () => route().name === 'copilot' ? state.copilotFrom : state.current || 'home'; // the screen the chat is about
  const date = (iso, o) => new Date(iso).toLocaleString('en-US', o);
  $('#bot').insertAdjacentHTML('afterbegin', status()); // above the chat's background
  return PosxChatbot.mount({
    assistant: { name: BOT_NAME },
    container: $('#bot'),
    launcher: 'floating', autoTuckMs: 0, minimizeOnOutsideClick: false,
    welcomeOrb: () => Object.assign(document.createElement('div'), { className: 'orb live', innerHTML: img('orb.svg', 104) + ORB_STARS }),
    noFocusOnOpen: matchMedia('(hover: none)').matches,
    assetUrl: file => CHATBOT_ICONS[file],
    onOpen: () => { if (route().name !== 'copilot') go('copilot'); },
    onClose: () => { if (route().name === 'copilot') go(state.copilotFrom, 'back'); },
    adapter: {
      user: () => ({ userId: 'pilot-sample-user', displayName: 'Alexander', roleIds: ['ROLE-MANAGER'] }),
      locale: () => ({ lang: 'en', tag: 'en-US', dir: 'ltr' }),
      tenantCurrency: () => 'USD', // the currency of the sample data; in the app it comes from the business's settings
      format: { money: v => money(v), quantity: v => v.toLocaleString('en-US'), date: v => date(v, { dateStyle: 'medium' }), dateTime: v => date(v, { dateStyle: 'medium', timeStyle: 'short' }) },
      getContext: () => ({ app: 'PILOT', screenId: 'pilot.' + under().replace('/', '.'), screenTitle: titleOf(under()), route: '/' + location.hash.slice(1), record: null, errorOnScreen: null }),
      navigate: to => {
        if (route().name !== 'copilot') return; // the user has already left the chat
        const [path, sec] = to.slice(7).split('#');
        if (sec) { state.section = sec; state.loc = 'All'; }
        go(path);
      },
      suggestions: () => startersFor(under()),
      talkExamples: () => ['how much did we sell today', 'show low stock items', 'which location is doing best', 'give me a summary'],
      voiceHelp: () => 'Ask about sales, purchases, stock or accounting.',
      api: copilotApi()
    }
  });
}
// Called for every screen: the chat shows only on the Copilot screen. Its conversation is kept for next time.
function showCopilot(name) {
  $('#bot').dataset.mode = name === 'copilot' ? 'chat' : 'off';
  if (name === 'copilot') {
    copilot.contextChanged();
    if (!copilot.isOpen()) copilot.open();
    if (state.question) { const q = state.question; state.question = ''; copilot.ask(q); }
  } else if (copilot.isOpen()) copilot.close();
}
