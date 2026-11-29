'use strict';
/* Menedżerski Panel Zarządzania — widok osoby z zespołu: „Mój przegląd” (tylko własne zadania, spotkania, prośby i ryzyka) */

const REQ_LABEL = { pending: ['Czeka na decyzję szefa', 'acc'], approved: ['Zatwierdzone', 'ok'], rejected: ['Odrzucone', 'bad'], changes: ['Zwrócone z uwagami', 'warn'] };

/* zadania pilne dla mnie: po terminie, wstrzymane, najbliższe 7 dni, reszta wg terminu */
function myFocusTasks(open, today) {
  const rank = (c) => (dueState(c) === 'overdue' ? 0 : cardTone(c) === 'hold' ? 1 : c.due && diffDays(c.due, today) <= 7 ? 2 : 3);
  return sortBy(open, (c) => rank(c) + (c.due || '9999') + norm(c.title));
}
function myActivityRows(n) {
  const rows = [];
  for (const c of Object.values(S.cards)) {
    if (c.archived || !isTask(c) || !iAm(c)) continue;
    for (const x of c.comments || []) rows.push({ ts: x.ts, by: x.by, cardId: c.id, title: c.title, text: x.text, kind: x.kind });
  }
  return sortBy(rows, (i) => i.ts).reverse().slice(0, n);
}

function renderMyOverview() {
  const me = memberById(ui.me) || BOSS; const today = todayStr();
  const mine = scopeCards(taskCards());
  const open = mine.filter((c) => !isCardClosed(c));
  const overdue = open.filter((c) => dueState(c) === 'overdue');
  const week = open.filter((c) => c.due && diffDays(c.due, today) >= 0 && diffDays(c.due, today) <= 7);
  const blocked = open.filter((c) => cardTone(c) === 'hold');
  const done = mine.filter(isCardClosed);
  const pct = mine.length ? Math.round((done.length / mine.length) * 100) : 0;
  const reqs = sortBy(Object.values(S.cards).filter((c) => !c.archived && c.decision && c.decision.by === ui.me), (c) => c.decision.asked || '').reverse();
  const reqPend = reqs.filter((c) => c.decision.status === 'pending');
  const meets = scopeMeetings(meetingsSorted()).filter((m) => m.date >= today && m.status !== 'done').slice(0, 4);
  const risks = risksSorted().filter((r) => r.status !== 'closed' && (r.owners || []).includes(ui.me));
  const focus = myFocusTasks(open, today).slice(0, 7);
  const first = me.name.split(' ')[0];

  const lead = open.length
    ? `Masz ${open.length} ${plural(open.length, 'otwarte zadanie', 'otwarte zadania', 'otwartych zadań')}${overdue.length ? `, z czego ${overdue.length} ${plural(overdue.length, 'jest', 'są', 'jest')} po terminie` : ''}${week.length ? `. W najbliższych 7 dniach mija termin ${week.length} ${plural(week.length, 'zadania', 'zadań', 'zadań')}` : ''}${blocked.length ? `. ${blocked.length} ${plural(blocked.length, 'zadanie jest wstrzymane', 'zadania są wstrzymane', 'zadań jest wstrzymanych')}` : ''}.`
    : 'Nie masz otwartych zadań. Możesz dodać nowe przyciskiem „Dodaj zadanie”.';
  const tone = overdue.length ? 'risk' : 'ok';

  const tiles = [
    ['Otwarte zadania', open.length, open.length ? 'do zrobienia' : 'wszystko zrobione', open.length ? '' : 'ok', 'open'],
    ['Po terminie', overdue.length, overdue.length ? 'wymaga reakcji' : 'brak zaległości', overdue.length ? 'bad' : 'ok', 'overdue'],
    ['Najbliższe 7 dni', week.length, week.length ? 'zbliżają się terminy' : 'spokojny tydzień', week.length ? 'warn' : 'ok', 'week'],
    ['Zakończone', `${pct}%`, `${done.length} z ${mine.length}`, '', 'all'],
    ['Moje prośby do szefa', reqPend.length, reqPend.length ? plural(reqPend.length, 'czeka na decyzję', 'czekają na decyzję', 'czeka na decyzję') : 'brak oczekujących', reqPend.length ? 'acc' : 'ok', 'req'],
  ].map(([t, v, s, tn, f]) => `<button class="tile ${tn}" data-act="my-go" data-f="${f}"><span class="tile-t">${t}</span><b class="tile-v">${v}</b><small>${tn === 'bad' ? ico('warn') : tn === 'warn' ? ico('info') : tn === 'ok' ? ico('check') : ''}${s}</small></button>`).join('');

  const taskRows = focus.length ? `<ul class="dl">${focus.map((c) => `<li><button class="dl-row" data-act="open-card" data-card="${c.id}"><span class="dl-d">${dueChip(c).replace(/<small.*$/, '')}</span><span class="dl-t">${esc(c.title)}</span><span class="tag ${cardTone(c) === 'hold' ? 'tag-warn' : ''}">${esc((S.lists[c.listId] || {}).title || '')}</span></button></li>`).join('')}</ul>${open.length > focus.length ? `<p class="foot-note">Pokazano ${focus.length} z ${open.length} otwartych zadań. ${btn('my-go', 'Wszystkie moje zadania', 'sm', 'data-f="open"')}</p>` : ''}` : '<div class="empty-note ok">Brak otwartych zadań.</div>';
  const reqRows = reqs.length ? `<ul class="hist my-req">${reqs.slice(0, 5).map((c) => { const d = c.decision; const [lbl, tn] = REQ_LABEL[d.status] || ['', '']; return `<li><span class="tag tag-${tn}">${lbl}</span><button class="lnk" data-act="open-card" data-card="${c.id}">${esc(c.title)}</button><span class="muted">${d.status === 'pending' ? relTime(d.asked) : relTime(d.at)}${d.note ? ' · ' + esc(d.note) : ''}</span></li>`; }).join('')}</ul>` : '<p class="muted">Nie wysyłałeś jeszcze próśb o decyzję. Zrobisz to z poziomu zadania („Poproś szefa o decyzję”).</p>';

  return `<div class="page-grid">
    <section class="hero">
      <div class="hero-main">
        <div class="hero-top">${avatar(me.id, 'sm')}<span class="muted">${esc(me.role || 'Członek zespołu')} · widok osoby: tylko Twoje sprawy</span></div>
        <h2 class="hero-h">Cześć, ${esc(first)}</h2>
        <p class="hero-p">${esc(lead)}</p>
        <div class="row gap wrap pt">${btn('my-go', 'Moje zadania', 'primary sm', 'data-f="open"')}${btn('goto-view', 'Mój harmonogram', 'sm', 'data-v="schedule"')}${btn('new-task', `${ico('plus')} Dodaj zadanie`, 'sm')}</div>
      </div>
      ${donut(pct, 'Moje zadania zakończone', 'zadań zakończonych')}
    </section>
    <div class="tiles tiles-5">${tiles}</div>
    <div class="cols-2">
      <section class="panel"><h2 class="ph">${ico('table')}Najpilniejsze dla mnie <span class="count">${open.length}</span><button class="lnk right" data-act="my-go" data-f="open">Wszystkie ${ico('arrow')}</button></h2>${taskRows}</section>
      <section class="panel"><h2 class="ph">${ico('calendar')}Moje najbliższe spotkania<button class="lnk right" data-act="goto-view" data-v="schedule">Harmonogram ${ico('arrow')}</button></h2>${meets.length ? meets.map((m) => `<button class="up-row" data-act="open-meeting" data-id="${m.id}"><span class="up-d"><b>${parseYmd(m.date).getDate()}</b><small>${MON_SHORT[parseYmd(m.date).getMonth()]}</small></span><span class="ag-t"><b>${esc(m.title)}</b><small>${m.start}–${m.end} · ${esc(m.room)}</small></span></button>`).join('') : '<p class="muted">Brak zaplanowanych spotkań z Twoim udziałem.</p>'}</section>
    </div>
    <div class="cols-2">
      <section class="panel"><h2 class="ph">${ico('gavel')}Moje prośby o decyzję <span class="count">${reqs.length}</span></h2>${reqRows}</section>
      <section class="panel"><h2 class="ph">${ico('shield')}Ryzyka, za które odpowiadam <span class="count">${risks.length}</span></h2>${risks.length ? `<ul class="top-risks">${risks.map((r) => `<li><span class="rbadge rl-${riskLevel(riskScore(r))}">${riskScore(r)}</span><span><b>${r.code}</b> ${esc(r.title)}<small class="muted block">${esc(r.action || '')}</small></span></li>`).join('')}</ul>` : '<p class="muted">Nie jesteś właścicielem żadnego otwartego ryzyka.</p>'}</section>
    </div>
    <section class="panel"><h2 class="ph">Aktywność przy moich zadaniach</h2>${activityHTML(8, myActivityRows(8))}</section>
  </div>`;
}

/* kafelki prowadzą do listy „Moje zadania” z odpowiednim filtrem */
A['my-go'] = (el) => {
  const f = el.dataset.f;
  Object.assign(ui.tf, { q: '', status: '', member: '', due: f === 'overdue' ? 'overdue' : f === 'week' ? 'week' : '', label: '', phase: '', period: 'now', group: 'status' });
  if (f === 'req') { const c = Object.values(S.cards).find((x) => !x.archived && x.decision && x.decision.by === ui.me && x.decision.status === 'pending'); if (c) { openCard(c.id); return; } }
  setView('tasks');
};
