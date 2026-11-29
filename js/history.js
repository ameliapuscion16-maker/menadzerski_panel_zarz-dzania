'use strict';
/* Menedżerski Panel Zarządzania — Historia i plan: oś roku 2026, aktywność miesiąc po miesiącu, trend wskaźników i plan na 3 miesiące */

const monthsRange = (from, to) => {
  const out = []; let [y, m] = from.split('-').map(Number); const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${pad(m)}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
};
const monthShort = (ym) => MON_SHORT[Number(ym.slice(5, 7)) - 1] + (ym.endsWith('-01') ? ' ' + ym.slice(2, 4) : '');
const monthLabel = (ym) => { const s = MONTHS[Number(ym.slice(5, 7)) - 1]; return `${s.charAt(0).toUpperCase()}${s.slice(1)} ${ym.slice(0, 4)}`; };
const kfmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')}k` : String(Math.round(n)));
const lastDayOf = (ym) => { const [y, m] = ym.split('-').map(Number); return ymd(new Date(y, m, 0)); };
const phaseTasks = (id) => allTasks().filter((c) => c.phase === id);

function histData() {
  const horizon = project().horizon || '2027-02-26';
  const months = monthsRange('2026-01', horizon.slice(0, 7));
  const z = () => Object.fromEntries(months.map((m) => [m, 0]));
  const done = z(), plan = z(), md = z(), mp = z(), spend = z();
  allTasks().forEach((c) => {
    if (isCardClosed(c)) { const m = (c.closedAt || c.due || '').slice(0, 7); if (m in done) done[m]++; }
    else if (c.due) { const m = c.due.slice(0, 7); if (m in plan) plan[m]++; }
  });
  Object.values(S.meetings).forEach((m) => { const k = m.date.slice(0, 7); if (!(k in md)) return; if (m.status === 'done') md[k]++; else mp[k]++; });
  (S.meta.budget.expenses || []).forEach((e) => { const k = (e.date || '').slice(0, 7); if (k in spend) spend[k] += Number(e.amount) || 0; });
  return { months, done, plan, md, mp, spend, horizon, curM: todayStr().slice(0, 7) };
}

function monthChart(title, d, solid, light, fmt, legend) {
  const max = Math.max(1, ...d.months.map((m) => (solid[m] || 0) + (light ? light[m] || 0 : 0)));
  return `<div class="mc"><h4>${title}</h4><div class="mc-bars">${d.months.map((m) => {
    const a = solid[m] || 0, b = light ? light[m] || 0 : 0;
    return `<div class="mc-col ${m === d.curM ? 'cur' : ''}" title="${monthLabel(m)}: ${fmt(a)}${b ? ` + ${fmt(b)} zaplanowane` : ''}"><span class="mc-v">${a + b ? fmt(a + b) : ''}</span><span class="mc-stack"><i class="mc-b plan" style="height:${(b / max) * 100}%"></i><i class="mc-b" style="height:${(a / max) * 100}%"></i></span><small>${monthShort(m)}</small></div>`;
  }).join('')}</div><p class="mc-leg"><i class="lg-s"></i>${legend[0]}${light ? `<i class="lg-p"></i>${legend[1]}` : ''}</p></div>`;
}

function yearGantt(d) {
  const first = d.months[0] + '-01', last = lastDayOf(d.months[d.months.length - 1]);
  const total = diffDays(last, first) + 1; const today = todayStr();
  const pos = (s) => (clamp(diffDays(s, first), 0, total) / total) * 100;
  const hdr = d.months.map((m) => `<span style="flex:${diffDays(lastDayOf(m), m + '-01') + 1}">${monthShort(m)}</span>`).join('');
  const rows = (S.meta.phases || []).map((p) => {
    const ts = phaseTasks(p.id); const dn = ts.filter(isCardClosed).length;
    const st = p.end < today ? 'done' : p.start <= today ? 'act' : 'next';
    return `<button class="yl-row" data-act="phase-open" data-id="${p.id}" title="${esc(p.name)}: ${fmtShort(p.start)} – ${fmtShort(p.end)}"><span class="yl-l"><b>${esc(p.name)}</b><small>${fmtShort(p.start)} – ${fmtShort(p.end)}</small></span><span class="yl-track"><i class="yl-bar st-${st}" style="left:${pos(p.start)}%;width:${Math.max(1.2, pos(p.end) - pos(p.start) + 100 / total)}%"><em>${ts.length ? `${dn}/${ts.length}` : ''}</em></i></span></button>`;
  }).join('');
  const ms = (S.meta.milestones || []).map((m) => `<i class="yl-ms" style="left:${pos(m.date)}%" title="${fmtLong(m.date)}: ${esc(m.title)}"></i>`).join('');
  const todayPos = today >= first && today <= last ? pos(today) : null;
  return `<div class="yl"><div class="yl-head"><span class="yl-l"></span><span class="yl-months">${hdr}</span></div><div class="yl-body">${rows}
    <div class="yl-row yl-msrow"><span class="yl-l"><b>Kamienie milowe</b><small>${(S.meta.milestones || []).length} dat</small></span><span class="yl-track">${ms}</span></div>
    ${todayPos !== null ? `<i class="yl-today" style="left:calc(var(--yl-label) + (100% - var(--yl-label)) * ${(todayPos / 100).toFixed(4)})" title="Dziś"></i>` : ''}</div></div>`;
}

function sparkline(row, pts) {
  const live = row.auto ? autoKpi(row.auto) : row.current;
  const all = pts.slice(); if (live !== null && live !== undefined) all.push(['teraz', live]);
  const vals = all.map((p) => p[1]); const lo = Math.min(...vals, row.target), hi = Math.max(...vals, row.target); const rng = (hi - lo) || 1;
  const W = 150, H = 44, pad = 5;
  const x = (i) => pad + (i / Math.max(1, all.length - 1)) * (W - 2 * pad), y = (v) => H - pad - ((v - lo) / rng) * (H - 2 * pad);
  const path = all.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const ok = row.mode === 'atmost' ? live <= row.target : live >= row.target;
  return `<div class="spark"><div class="spark-h"><span>${esc(row.name)}</span><b class="${live === null || live === undefined ? '' : ok ? 'ok' : 'bad'}">${live === null || live === undefined ? '—' : live}${esc(row.unit)}</b></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend: ${esc(row.name)}"><line x1="${pad}" x2="${W - pad}" y1="${y(row.target).toFixed(1)}" y2="${y(row.target).toFixed(1)}" stroke="var(--ink-3)" stroke-dasharray="3 3" stroke-width="1"/><path d="${path}" fill="none" stroke="var(--s1)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(all.length - 1).toFixed(1)}" cy="${y(vals[vals.length - 1]).toFixed(1)}" r="3.6" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"/></svg>
    <small>od ${all[0][1]}${esc(row.unit)} (${monthShort(all[0][0])}) · cel ${row.mode === 'atmost' ? '≤' : '≥'} ${row.target}${esc(row.unit)}</small></div>`;
}

function futureItems() {
  const end = project().end || '9999-12-31';
  const items = [];
  allTasks().filter((c) => !isCardClosed(c) && c.due && c.due > end).forEach((c) => items.push({ k: 't', date: c.due, time: '99:99', c }));
  Object.values(S.meetings).filter((m) => m.status !== 'done' && m.date > end).forEach((m) => items.push({ k: 'm', date: m.date, time: m.start, m }));
  return sortBy(items, (i) => i.date + i.time);
}
const histFilter = { v: 'all' };
function futureHTML() {
  const items = futureItems().filter((i) => histFilter.v === 'all' || (histFilter.v === 'tasks' ? i.k === 't' : i.k === 'm'));
  if (!items.length) return '<div class="empty-note">Brak zaplanowanych pozycji w tym wyborze.</div>';
  const by = {}; items.forEach((i) => { (by[i.date.slice(0, 7)] = by[i.date.slice(0, 7)] || []).push(i); });
  return Object.keys(by).sort().map((k) => `<h3 class="fm-h">${monthLabel(k)} <small>${by[k].length}</small></h3><ul class="fm">${by[k].map((i) => {
    const series = i.k === 't' ? i.c.series : i.m.series;
    const own = i.k === 't' ? i.c.members : i.m.participants;
    return `<li><button data-act="${i.k === 't' ? 'open-card' : 'open-meeting'}" ${i.k === 't' ? `data-card="${i.c.id}"` : `data-id="${i.m.id}"`}><span class="fm-d"><b>${parseYmd(i.date).getDate()}</b><small>${DOW[dowIdx(i.date)]}</small></span><span class="fm-ic">${ico(i.k === 't' ? 'checksq' : 'calendar')}</span><span class="fm-t"><b>${esc(i.k === 't' ? i.c.title : i.m.title)}</b><small>${i.k === 'm' ? `${i.m.start}–${i.m.end} · ${esc(i.m.room)}` : 'zadanie'}${series ? ` · <span class="rec">↻ ${esc(series.label || '')}</span>` : ''}</small></span><span class="av-stack">${avatarStack((own || []).slice(0, 4), 'xs')}</span></button></li>`;
  }).join('')}</ul>`).join('');
}

function renderHistoryView() {
  const d = histData(); const today = todayStr();
  const doneAll = allTasks().filter((c) => isCardClosed(c) && (c.closedAt || c.due || '9') <= today + 'T23:59:59');
  const doneBefore = doneAll.filter((c) => c.hist).length;
  const mDone = Object.values(S.meetings).filter((m) => m.status === 'done').length;
  const mPlan = Object.values(S.meetings).filter((m) => m.status !== 'done' && m.date > (project().end || '')).length;
  const exps = (S.meta.budget.expenses || []).filter((e) => (e.date || '') <= today);
  const spendAll = sum(exps, (e) => Number(e.amount) || 0); const pjStart = project().start || '';
  const spendBefore = sum(exps.filter((e) => e.date < pjStart), (e) => Number(e.amount) || 0);
  const fut = futureItems(); const rec = fut.filter((i) => (i.k === 't' ? i.c.series : i.m.series)).length;
  const tiles = [
    ['Zadania zakończone w 2026', doneAll.length, `w tym ${doneBefore} przed startem badania jesiennego`],
    ['Spotkania odbyte', mDone, `zaplanowanych po badaniu: ${mPlan}`],
    ['Wydatki od stycznia', money(spendAll), `w tym ${money(spendBefore)} poza budżetem projektu`],
    ['Plan na 3 miesiące', fut.length, `w tym ${rec} cyklicznych (↻)`],
  ].map(([t, v, s]) => `<div class="tile"><span class="tile-t">${t}</span><b class="tile-v">${v}</b><small>${s}</small></div>`).join('');
  const kpis = ['k2', 'k3', 'k7'].map((id) => { const row = (S.meta.scorecard.rows || []).find((r) => r.id === id); const pts = (S.meta.kpiHistory || {})[id]; return row && pts ? sparkline(row, pts) : ''; }).join('');
  const phases = (S.meta.phases || []).map((p) => {
    const ts = phaseTasks(p.id); const dn = ts.filter(isCardClosed).length; const st = p.end < today ? 'done' : p.start <= today ? 'act' : 'next';
    const who = [...new Set(ts.flatMap((c) => c.members || []))];
    const mt = Object.values(S.meetings).filter((m) => m.date >= p.start && m.date <= p.end).length;
    return `<div class="ph-card st-${st}"><div class="ph-h"><span class="tag ${st === 'done' ? 'tag-ok' : st === 'act' ? 'tag-acc' : ''}">${{ done: 'zakończona', act: 'w toku', next: 'zaplanowana' }[st]}</span><small>${fmtShort(p.start)} – ${fmtShort(p.end)}</small></div><h3>${esc(p.name)}</h3><p>${esc(p.note || '')}</p>
      <div class="ph-st"><span><b>${dn}/${ts.length}</b> zadań</span><span><b>${mt}</b> spotkań</span><span class="av-stack">${avatarStack(who, 'xs')}</span></div>${btn('phase-open', 'Zobacz zadania', 'sm', `data-id="${p.id}"`)}</div>`;
  }).join('');
  const msList = sortBy(S.meta.milestones || [], (m) => m.date).map((m) => `<li class="${m.date <= today ? 'past' : ''}"><i></i><b>${fmtShort(m.date)} ${m.date.slice(0, 4) !== '2026' ? m.date.slice(0, 4) : ''}</b> ${esc(m.title)}</li>`).join('');
  return `<div class="page-grid">
    <div class="tiles">${tiles}</div>
    <section class="panel"><h2 class="ph">Oś roku: styczeń 2026 – luty 2027 <small>kliknij fazę, aby zobaczyć jej zadania</small></h2>${yearGantt(d)}<ul class="ms-list">${msList}</ul>
      <ul class="legend inline"><li><i class="st-done"></i>zakończona</li><li><i class="st-act"></i>w toku</li><li><i class="st-next"></i>zaplanowana</li><li><i class="ms-dot"></i>kamień milowy</li></ul></section>
    <section class="panel"><h2 class="ph">Aktywność miesiąc po miesiącu</h2>
      <div class="mcharts">${monthChart('Zadania', d, d.done, d.plan, String, ['zakończone', 'zaplanowane'])}${monthChart('Spotkania', d, d.md, d.mp, String, ['odbyte', 'zaplanowane'])}${monthChart('Wydatki (zł)', d, d.spend, null, kfmt, ['wydatki'])}</div></section>
    <div class="cols-2">
      <section class="panel"><h2 class="ph">Trend wskaźników <small>pomiary co miesiąc, ostatni punkt: teraz</small></h2><div class="sparks">${kpis}</div></section>
      <section class="panel"><h2 class="ph">Zaplanowane na najbliższe miesiące <small>po zakończeniu badania jesiennego</small></h2>
        <div class="seg" role="group" aria-label="Pokaż">${[['all', 'Wszystko'], ['tasks', 'Zadania'], ['meet', 'Spotkania']].map(([v, t]) => `<button class="${histFilter.v === v ? 'on' : ''}" data-act="hist-filter" data-v="${v}" aria-pressed="${histFilter.v === v}">${t}</button>`).join('')}</div>
        <div class="fm-wrap" id="fm-body">${futureHTML()}</div>
        <p class="hint">↻ oznacza zadanie lub spotkanie cykliczne. Zadanie z włączonym powtarzaniem po zakończeniu tworzy kolejne samo; pozostałe są zaplanowane z góry.</p></section>
    </div>
    <section class="panel"><h2 class="ph">Fazy roku</h2><div class="ph-cards">${phases}</div></section>
  </div>`;
}
A['phase-open'] = (el) => { Object.assign(ui.tf, { q: '', status: '', member: '', due: '', label: '', phase: el.dataset.id, period: 'all', group: 'miesiac' }); setView('tasks'); };
A['hist-filter'] = (el) => { histFilter.v = el.dataset.v; requestRender({ only: 'main' }); };
