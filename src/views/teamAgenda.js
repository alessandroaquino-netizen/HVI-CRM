// Team Meeting: the weekly agenda inside the Hub, in the order of Adriana's agenda (Dec 2026):
// Wins · KPI review · Rock review · Operational alignment · Customer/Team headlines · To-do review · Issues (IDS) · Conclude.
// Meeting notes (Google Meet) can be uploaded to propose to-dos and takeaways (src/agenda/notes.js).
// To-dos and issues carry across meetings: open ones show in every meeting until they are done / solved.
import { supabase } from '../supabase.js';
import { readThreadFile } from '../controllers/emailDates.js';
import { formatDate } from '../utils.js';
import { parseNotes, docxXmlToText, matchOwner, plusDays, dropsInWeek, carryOver, EMAIL_DAYS, DEFAULT_EMAILS, MEETING_TYPES, typeOf } from '../agenda/notes.js';
import { evaluateKpi, quarterWeeks, currentQuarter, fmtValue, STATUS_LABEL } from '../kpi/status.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

let ctx = null;            // { users(), email(), openScorecard(), mock }
let data = null;           // { meetings, todos, issues }
let loading = null;
const st = { type: 'dtc', meetingId: null, showDoneTodos: false, showSolved: false, err: '' };

export function initAgenda(c) { ctx = c; }

// ─── data ────────────────────────────────────────────────────────────────
const mem = { meetings: [], todos: [], issues: [] };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
async function q(table, op, payload, id) {
  if (ctx?.mock) {
    const arr = mem[{ team_meetings: 'meetings', team_todos: 'todos', team_issues: 'issues' }[table]];
    if (op === 'insert') { const row = { id: uid(), created_at: new Date().toISOString(), ...payload }; arr.push(row); return row; }
    if (op === 'update') { Object.assign(arr.find(r => r.id === id) || {}, payload); return null; }
    if (op === 'delete') { arr.splice(arr.findIndex(r => r.id === id), 1); return null; }
  }
  if (op === 'insert') { const { data: row, error } = await supabase.from(table).insert(payload).select().single(); if (error) throw error; return row; }
  if (op === 'update') { const { error } = await supabase.from(table).update(payload).eq('id', id); if (error) throw error; return null; }
  if (op === 'delete') { const { error } = await supabase.from(table).delete().eq('id', id); if (error) throw error; return null; }
}
async function load() {
  if (ctx?.mock) { data = { meetings: [...mem.meetings], todos: [...mem.todos], issues: [...mem.issues] }; return; }
  const [m, t, i] = await Promise.all([
    supabase.from('team_meetings').select('*').order('meeting_date', { ascending: false }).order('created_at', { ascending: false }).limit(200),
    supabase.from('team_todos').select('*').order('created_at', { ascending: true }),
    supabase.from('team_issues').select('*').order('created_at', { ascending: true }),
  ]);
  const err = m.error || t.error || i.error; if (err) throw err;
  data = { meetings: m.data || [], todos: t.data || [], issues: i.data || [] };
}
async function reload() { await load(); renderTeamAgenda(); }
async function guard(fn) { try { st.err = ''; await fn(); } catch (e) { st.err = e.message || String(e); } await reload(); }

// ─── owner picker (same people list as the scorecard) ───────────────────
const people = () => (ctx?.users?.() || []).filter(u => u.status !== 'disabled');
const ownerOptions = sel => `<option value="">Owner</option>${people().map(u => `<option value="${esc(u.email)}"${sel === u.email ? ' selected' : ''}>${esc(u.full_name || u.email)}</option>`).join('')}`;
const ownerFrom = email => { const u = people().find(x => x.email === email); return { owner_email: email || null, owner_name: u ? (u.full_name || u.email) : null }; };

// ─── render ──────────────────────────────────────────────────────────────
export function renderTeamAgenda() {
  const el = document.getElementById('teamAgendaView'); if (!el || !ctx) return;
  if (!data) {
    el.innerHTML = '<div style="color:var(--text3);padding:2rem">Loading the meeting agenda…</div>';
    if (!loading) loading = load().then(() => renderTeamAgenda()).catch(e => { el.innerHTML = `<div class="notes-display" style="border-left:3px solid var(--red)">Could not load the meeting agenda: ${esc(e.message || e)}</div>`; }).finally(() => { loading = null; });
    return;
  }
  const mine = rows => rows.filter(r => typeOf(r) === st.type);
  const meetings = mine(data.meetings), todos = mine(data.todos), issues = mine(data.issues);
  const type = MEETING_TYPES.find(t => t.id === st.type);
  if (!st.meetingId || !meetings.some(m => m.id === st.meetingId)) st.meetingId = meetings[0]?.id || null;
  const m = meetings.find(x => x.id === st.meetingId);

  const openTodos = todos.filter(t => !t.done_at).sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
  const prevDate = m ? meetings.filter(x => x.meeting_date < m.meeting_date)[0]?.meeting_date : null;
  const doneTodos = todos.filter(t => t.done_at && (!prevDate || t.done_at.slice(0, 10) > prevDate)).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const openIssues = issues.filter(i => i.status === 'open').sort((a, b) => (b.priority - a.priority) || a.created_at.localeCompare(b.created_at));
  const closedIssues = issues.filter(i => i.status !== 'open').sort((a, b) => String(b.solved_at || '').localeCompare(String(a.solved_at || ''))).slice(0, 30);

  const meetingList = meetings.length ? meetings.map(x => `<button class="ag-meeting${x.id === st.meetingId ? ' active' : ''}" data-ag-pick="${x.id}"><b>${formatDate(x.meeting_date)}</b><span>${esc(x.title)}</span></button>`).join('') : '<div class="mo-meta" style="padding:8px">No meetings yet.</div>';

  const sx = m?.sections || {};
  const box = (key, label, { rows = 3, hint = '', ph = '' } = {}) => `${label ? `<label class="ag-label">${label}</label>` : ''}${hint ? `<div class="mo-meta">${hint}</div>` : ''}<textarea class="ag-text" data-ag-sx="${key}" rows="${rows}" placeholder="${esc(ph)}">${esc(sx[key] || '')}</textarea>`;
  const line = (key, label, ph = '') => `<div class="ag-line"><span>${label}</span><input data-ag-sx="${key}" value="${esc(sx[key] || '')}" placeholder="${esc(ph)}"></div>`;
  const head = (id, title, extra = '') => `<div class="section-divider" id="ag-${id}">${title}${extra}</div>`;
  const todoRow = t => { const late = !t.done_at && t.due_date && t.due_date < today(); return `<div class="ag-row${t.done_at ? ' done' : ''}">
      <input type="checkbox" data-todo-done="${t.id}" ${t.done_at ? 'checked' : ''} aria-label="Done">
      <span class="ag-row-text">${esc(t.text)}</span>
      <span class="ag-row-meta">${esc(t.owner_name || '')}${t.due_date ? ` · <span style="color:${late ? 'var(--red)' : 'var(--text3)'}">due ${formatDate(t.due_date)}${late ? ' (late)' : ''}</span>` : ''}</span>
      <button class="btn btn-sm btn-ghost" data-todo-del="${t.id}" title="Delete">✕</button></div>`; };
  const issueRow = i => `<div class="ag-row${i.status !== 'open' ? ' done' : ''}">
      ${i.status === 'open' ? `<select data-issue-prio="${i.id}" title="Priority" class="ag-prio">${[[2, 'High'], [1, 'Med'], [0, 'Low']].map(([v, l]) => `<option value="${v}"${Number(i.priority) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>` : `<span class="ag-row-meta">${i.status === 'solved' ? '✓ Solved' : 'Dropped'}</span>`}
      <span class="ag-row-text"><b>${esc(i.title)}</b>${i.details ? `<div class="mo-meta">${esc(i.details)}</div>` : ''}${i.resolution && i.status !== 'open' ? `<div class="mo-meta">→ ${esc(i.resolution)}</div>` : ''}</span>
      <span class="ag-row-meta">${esc(i.owner_name || '')}</span>
      ${i.status === 'open' ? `<input class="ag-decision" data-issue-decision="${i.id}" value="${esc(i.resolution || '')}" placeholder="Decision / to-do">` : ''}
      ${i.status === 'open' ? `<button class="btn btn-sm" data-issue-solve="${i.id}">Solved</button><button class="btn btn-sm btn-ghost" data-issue-drop="${i.id}" title="Drop this issue">Drop</button>` : `<button class="btn btn-sm btn-ghost" data-issue-reopen="${i.id}">Reopen</button>`}</div>`;

  const products = (ctx.products?.() || []).filter(p => !p.archived_at);
  const names = list => list.map(p => `${p.name} (${formatDate(p.drop_date)})`).join(', ');
  const thisDrops = m ? names(dropsInWeek(products, m.meeting_date)) : '', nextDrops = m ? names(dropsInWeek(products, plusDays(m.meeting_date, 7))) : '';
  const email = sx.email || DEFAULT_EMAILS;

  el.innerHTML = `
    ${st.err ? `<div class="notes-display" style="border-left:3px solid var(--red);margin-bottom:10px">${esc(st.err)}</div>` : ''}
    <div class="ag-layout">
      <aside class="ag-side">
        <div class="ag-topics" role="group" aria-label="Which meeting" style="margin:0">${MEETING_TYPES.map(t => `<button data-ag-type="${t.id}" aria-pressed="${t.id === st.type}" ${t.id === st.type ? 'style="border-color:var(--brand);color:var(--text)"' : ''}>${t.label} meeting</button>`).join('')}</div>
        <button class="btn btn-accent" id="agNew" style="width:100%">+ New meeting</button>
        <div class="ag-list">${meetingList}</div>
      </aside>
      <section class="ag-main">${!m ? `<div class="mo-note">Start the first ${type.label} meeting with <b>+ New meeting</b>. Every meeting follows the same agenda; open to-dos and issues carry over on their own.</div>` : `
        <div class="ag-head">
          <input type="date" id="agDate" value="${m.meeting_date}" aria-label="Meeting date">
          <input id="agTitle" value="${esc(m.title)}" aria-label="Meeting title">
          <span id="agSaved" class="mo-meta"></span>
          <button class="btn btn-sm" id="agImport">Upload meeting notes</button>
          <button class="btn btn-sm btn-danger" id="agDelete">Delete</button>
        </div>
        <nav class="ag-topics" aria-label="Agenda topics">${TOPICS.map(([id, label], i) => `<button data-ag-go="${id}">${i + 1}. ${label}</button>`).join('')}</nav>

        <div class="ag-sec">${head('wins', '1 · Wins')}${sx.last_takeaways ? `<div class="mo-note" style="white-space:pre-line"><b>Last meeting's takeaways</b>\n${esc(sx.last_takeaways)}</div>` : ''}${box('wins', '', { ph: 'Good news since the last meeting' })}</div>

        <div class="ag-sec">${head('kpis', '2 · KPI review')}${kpiReview()}<button class="btn btn-sm" data-ag-open="scorecard">Open the Scorecard ↗</button>
          <textarea class="ag-text" data-ag-field="scorecard_notes" rows="2" placeholder="Notes from the KPI review" style="margin-top:8px">${esc(m.scorecard_notes || '')}</textarea></div>

        <div class="ag-sec">${head('rocks', '3 · Rock review')}${rockReview()}<button class="btn btn-sm" data-ag-open="rocks">Open the Rocks ↗</button>${box('rocks', '', { rows: 2, ph: 'Notes from the Rock review' })}</div>

        <div class="ag-sec">${head('alignment', '4 · Operational alignment')}
          ${st.type === 'b2b' ? `<div class="ag-grid">
            <div><h4>Sales pipeline</h4>${line('b2b_followups', 'Follow-ups due')}${line('b2b_proposals', 'Proposals out', 'Waiting for an answer')}${line('b2b_closing', 'Close to signing')}</div>
            <div><h4>Projects</h4>${line('b2b_design', 'In design')}${line('b2b_sample', 'In sampling')}${line('b2b_production', 'In production')}${line('b2b_flags', 'Flags', 'Late, blocked or unpaid')}</div>
            <div><h4>Outreach</h4>${line('b2b_outreach', 'Companies to contact')}${line('b2b_conferences', 'Conferences coming up')}</div>
          </div>` : `<div class="ag-grid">
            <div><h4>Product launch</h4>
              ${line('drop_this', "This week's drop", thisDrops || 'Product or giveaway')}${thisDrops ? `<div class="mo-meta">Calendar: ${esc(thisDrops)}</div>` : ''}
              ${line('drop_flags', 'Supplier / production flags', 'Anything late or at risk')}
              ${line('drop_next', "Next week's drop", nextDrops || 'Product')}${nextDrops ? `<div class="mo-meta">Calendar: ${esc(nextDrops)}</div>` : ''}
            </div>
            <div><h4>Email schedule (Aira)</h4>${EMAIL_DAYS.map(([k, l]) => `<div class="ag-line"><span>${l}</span><input data-ag-email="${k}" value="${esc(email[k] || '')}"></div>`).join('')}</div>
            <div><h4>Blogs (Kuerstine)</h4>${line('blog_story', 'Customer story')}${line('blog_misc', 'Misc blog')}</div>
            <div><h4>Creatives (Ryanne)</h4>${line('cr_launch', 'Product launch')}${line('cr_story', 'Customer story / blog')}${line('cr_ugc', 'UGC')}</div>
          </div>`}
          ${m.alignment ? `<label class="ag-label">Alignment notes</label><textarea class="ag-text" data-ag-field="alignment" rows="3">${esc(m.alignment)}</textarea>` : ''}</div>

        <div class="ag-sec">${head('headlines', '5 · Customer / team headlines')}<div class="mo-meta">Brief updates for the team's awareness, one per line.</div>
          <div class="ag-grid"><div>${box('headlines_customer', 'Customer / market headline', { rows: 6 })}</div><div>${box('headlines_team', 'Team headline', { rows: 6, ph: 'Travel and PTO schedule…' })}</div></div></div>

        <div class="ag-sec">${head('todos', '6 · To-do review', ` <span style="font-weight:400;text-transform:none;letter-spacing:0">— ${openTodos.length} open</span>`)}
          ${openTodos.map(todoRow).join('') || '<div class="mo-meta">No open to-dos.</div>'}
          <div class="ag-add"><input id="tdText" placeholder="New to-do"><select id="tdOwner">${ownerOptions('')}</select><input type="date" id="tdDue" aria-label="Due date"><button class="btn btn-sm btn-accent" id="tdAdd">Add to-do</button></div>
          ${doneTodos.length ? `<details class="dtc-fold" ${st.showDoneTodos ? 'open' : ''} id="agDoneTodos"><summary>Done since the last meeting (${doneTodos.length})</summary><div class="dtc-fold-body">${doneTodos.map(todoRow).join('')}</div></details>` : ''}
        </div>

        <div class="ag-sec">${head('issues', '7 · Issues: identify, discuss, solve', ` <span style="font-weight:400;text-transform:none;letter-spacing:0">— ${openIssues.length} open</span>`)}
          <div class="mo-meta">Name the real issue, not the symptom. Set the priority, then write the decision or the to-do.</div>
          ${openIssues.map(issueRow).join('') || '<div class="mo-meta">No open issues.</div>'}
          <div class="ag-add"><input id="isTitle" placeholder="New issue"><input id="isDetails" placeholder="Details (optional)"><select id="isOwner">${ownerOptions('')}</select><button class="btn btn-sm btn-accent" id="isAdd">Add issue</button></div>
          ${closedIssues.length ? `<details class="dtc-fold" ${st.showSolved ? 'open' : ''} id="agSolved"><summary>Solved or dropped (${closedIssues.length})</summary><div class="dtc-fold-body">${closedIssues.map(issueRow).join('')}</div></details>` : ''}
        </div>

        <div class="ag-sec">${head('conclude', '8 · Conclude: confirm to-dos')}
          <div class="mo-meta">${openTodos.length} open to-do${openTodos.length === 1 ? '' : 's'}${openTodos.length ? ': ' + esc([...new Set(openTodos.map(t => t.owner_name || 'no owner'))].join(', ')) : ''}. Check that each one has an owner and a date.</div>
          ${box('takeaways', 'Key takeaways (shown at the top of the next meeting)')}
          <label class="ag-label">Wrap-up</label><textarea class="ag-text" data-ag-field="conclusion" rows="2" placeholder="Messages to send, meeting rating (1–10)">${esc(m.conclusion || '')}</textarea></div>`}
      </section>
    </div>`;
  wire(el, m);
}

// ─── wiring ──────────────────────────────────────────────────────────────
function wire(el, m) {
  const me = ctx.email?.() || null;
  el.querySelector('#agNew')?.addEventListener('click', () => guard(async () => {
    const row = await q('team_meetings', 'insert', { meeting_type: st.type, meeting_date: today(), title: MEETING_TYPES.find(t => t.id === st.type).title, created_by: me, sections: carryOver(data.meetings.find(x => typeOf(x) === st.type), st.type) });
    st.meetingId = row.id;
  }));
  el.querySelectorAll('[data-ag-type]').forEach(b => b.addEventListener('click', () => { st.type = b.dataset.agType; st.meetingId = null; renderTeamAgenda(); }));
  el.querySelectorAll('[data-ag-pick]').forEach(b => b.addEventListener('click', () => { st.meetingId = b.dataset.agPick; renderTeamAgenda(); }));
  if (!m) return;

  // Text fields save when you leave them, without re-drawing the page (so typing is never interrupted).
  const saved = el.querySelector('#agSaved');
  const saveField = async (patch) => {
    saved.textContent = 'Saving…';
    try { await q('team_meetings', 'update', { ...patch, updated_at: new Date().toISOString() }, m.id); Object.assign(m, patch); saved.textContent = 'Saved ✓'; }
    catch (e) { saved.textContent = 'Not saved: ' + (e.message || e); saved.style.color = 'var(--red)'; }
  };
  // section fields live in one JSON column; each save sends the whole, current object
  el.querySelectorAll('[data-ag-sx]').forEach(t => t.addEventListener('change', () => saveField({ sections: { ...(m.sections || {}), [t.dataset.agSx]: t.value } })));
  el.querySelectorAll('[data-ag-email]').forEach(t => t.addEventListener('change', () => saveField({ sections: { ...(m.sections || {}), email: { ...(m.sections?.email || DEFAULT_EMAILS), [t.dataset.agEmail]: t.value } } })));
  el.querySelectorAll('[data-ag-go]').forEach(b => b.addEventListener('click', () => el.querySelector('#ag-' + b.dataset.agGo)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  el.querySelectorAll('[data-ag-open]').forEach(b => b.addEventListener('click', () => ctx.openScorecard?.(b.dataset.agOpen)));
  el.querySelectorAll('[data-issue-decision]').forEach(i => i.addEventListener('change', async () => { try { await q('team_issues', 'update', { resolution: i.value.trim() || null }, i.dataset.issueDecision); const row = data.issues.find(x => x.id === i.dataset.issueDecision); if (row) row.resolution = i.value.trim(); } catch (e) { alert('Could not save: ' + (e.message || e)); } }));
  el.querySelector('#agImport').addEventListener('click', () => openImport(m));
  el.querySelectorAll('[data-ag-field]').forEach(t => t.addEventListener('change', () => saveField({ [t.dataset.agField]: t.value })));
  el.querySelector('#agTitle').addEventListener('change', e => saveField({ title: e.target.value.trim() || 'Weekly team meeting' }));
  el.querySelector('#agDate').addEventListener('change', e => { if (e.target.value) guard(() => q('team_meetings', 'update', { meeting_date: e.target.value }, m.id)); });
  el.querySelector('#agDelete').addEventListener('click', () => {
    if (!confirm(`Delete the meeting of ${formatDate(m.meeting_date)}? Its notes are removed; to-dos and issues stay.`)) return;
    guard(async () => { await q('team_meetings', 'delete', null, m.id); st.meetingId = null; });
  });

  el.querySelector('#tdAdd').addEventListener('click', () => {
    const text = el.querySelector('#tdText').value.trim(); if (!text) return;
    guard(() => q('team_todos', 'insert', { meeting_type: typeOf(m), meeting_id: m.id, text, due_date: el.querySelector('#tdDue').value || null, created_by: me, ...ownerFrom(el.querySelector('#tdOwner').value) }));
  });
  el.querySelector('#tdText').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('#tdAdd').click(); });
  el.querySelectorAll('[data-todo-done]').forEach(c => c.addEventListener('change', () => guard(() => q('team_todos', 'update', { done_at: c.checked ? new Date().toISOString() : null }, c.dataset.todoDone))));
  el.querySelectorAll('[data-todo-del]').forEach(b => b.addEventListener('click', () => { if (confirm('Delete this to-do?')) guard(() => q('team_todos', 'delete', null, b.dataset.todoDel)); }));

  el.querySelector('#isAdd').addEventListener('click', () => {
    const title = el.querySelector('#isTitle').value.trim(); if (!title) return;
    guard(() => q('team_issues', 'insert', { meeting_type: typeOf(m), meeting_id: m.id, title, status: 'open', priority: 1, details: el.querySelector('#isDetails').value.trim() || null, created_by: me, ...ownerFrom(el.querySelector('#isOwner').value) }));
  });
  el.querySelector('#isTitle').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('#isAdd').click(); });
  el.querySelectorAll('[data-issue-prio]').forEach(s => s.addEventListener('change', () => guard(() => q('team_issues', 'update', { priority: Number(s.value) }, s.dataset.issuePrio))));
  el.querySelectorAll('[data-issue-solve]').forEach(b => b.addEventListener('click', () => {
    const typed = el.querySelector(`[data-issue-decision="${b.dataset.issueSolve}"]`)?.value;
    const resolution = typed || prompt('How was it solved? (optional — e.g. the to-do that came out of it)');
    if (resolution === null) return;
    guard(() => q('team_issues', 'update', { status: 'solved', resolution: resolution.trim() || null, solved_at: new Date().toISOString() }, b.dataset.issueSolve));
  }));
  el.querySelectorAll('[data-issue-drop]').forEach(b => b.addEventListener('click', () => guard(() => q('team_issues', 'update', { status: 'dropped', solved_at: new Date().toISOString() }, b.dataset.issueDrop))));
  el.querySelectorAll('[data-issue-reopen]').forEach(b => b.addEventListener('click', () => guard(() => q('team_issues', 'update', { status: 'open', resolution: null, solved_at: null }, b.dataset.issueReopen))));
  el.querySelector('#agDoneTodos')?.addEventListener('toggle', e => { st.showDoneTodos = e.target.open; });
  el.querySelector('#agSolved')?.addEventListener('toggle', e => { st.showSolved = e.target.open; });
}

const TOPICS = [['wins', 'Wins'], ['kpis', 'KPIs'], ['rocks', 'Rocks'], ['alignment', 'Alignment'], ['headlines', 'Headlines'], ['todos', 'To-dos'], ['issues', 'Issues'], ['conclude', 'Conclude']];

// ─── KPI and Rock review: what needs attention, straight from the Scorecard ──
function kpiReview() {
  const k = ctx.kpis?.(); if (!k) return '';
  const quarter = currentQuarter(); const list = k.kpis.filter(x => x.quarter === quarter && x.active && x.visibility !== 'founders' && x.target_value != null);
  const flagged = list.map(x => ({ x, e: evaluateKpi(x, k.values.filter(v => v.kpi_id === x.id), quarterWeeks(quarter)) })).filter(r => r.e.status === 'off_track' || r.e.status === 'at_risk');
  if (!list.length) return '<div class="mo-meta">No KPIs for this quarter yet.</div>';
  if (!flagged.length) return '<div class="mo-meta">Every KPI with a number is on track.</div>';
  return `<details class="dtc-fold" open><summary>${flagged.length} of ${list.length} KPIs need attention</summary><div class="dtc-fold-body">${flagged.map(({ x, e }) => `<div class="ag-row"><span class="ag-row-text">${esc(x.name)}</span><span class="ag-row-meta">${esc(x.owner_name)} · ${esc(fmtValue(x.unit, e.last))} · ${STATUS_LABEL[e.status]}</span></div>`).join('')}</div></details>`;
}
function rockReview() {
  const k = ctx.kpis?.(); if (!k) return '';
  const list = k.rocks.filter(r => r.quarter === currentQuarter() && r.visibility !== 'founders');
  const label = { not_started: 'Not started', in_progress: 'In progress', at_risk: 'At risk', done: 'Done' };
  return list.length ? `<details class="dtc-fold"><summary>${list.length} rocks this quarter</summary><div class="dtc-fold-body">${list.map(r => `<div class="ag-row"><span class="ag-row-text">${esc(r.title)}</span><span class="ag-row-meta">${esc(r.owner_name)} · ${label[r.status] || r.status}</span></div>`).join('')}</div></details>` : '<div class="mo-meta">No rocks for this quarter yet.</div>';
}

// ─── Upload meeting notes → proposed to-dos and takeaways ──────────────
async function readNotes(file) {
  if (/\.docx$/i.test(file.name)) {
    const XLSX = await import('xlsx'); const CFB = XLSX.CFB || XLSX.default.CFB;
    const zip = CFB.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
    const doc = CFB.find(zip, '/word/document.xml'); if (!doc) throw new Error('This Word file could not be read.');
    return docxXmlToText(new TextDecoder().decode(new Uint8Array(doc.content)));
  }
  return (await readThreadFile(file)).text;
}
function openImport(m) {
  const overlay = document.getElementById('modalOverlay'); const box = document.getElementById('modalBox'); box.removeAttribute('data-drop-modal');
  const close = () => overlay.classList.add('hidden');
  box.innerHTML = `<div class="modal-header"><h3>Upload meeting notes</h3><button class="btn btn-sm btn-ghost" data-x>✕</button></div>
    <div class="modal-body"><p class="sc-modal-sub">Upload the Google Meet “Notes by Gemini” (Word, PDF or text), or paste the notes. To-dos come from the “Next steps” list. Nothing is saved until you confirm.</p>
      <div class="form-row"><label>File</label><input type="file" id="ntFile" accept=".docx,.txt,.md,.pdf"></div>
      <div class="form-row"><label>Or paste the notes</label><textarea id="ntText" rows="6"></textarea></div>
      <div id="ntResult"></div></div>
    <div class="modal-footer"><button class="btn" data-x>Cancel</button><button class="btn" id="ntRead">Read notes</button><button class="btn btn-accent" id="ntSave" disabled>Save</button></div>`;
  overlay.classList.remove('hidden');
  box.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', close));
  let found = null;
  const read = async () => {
    const out = box.querySelector('#ntResult');
    try {
      const file = box.querySelector('#ntFile').files[0];
      found = parseNotes(file ? await readNotes(file) : box.querySelector('#ntText').value);
    } catch (e) { out.innerHTML = `<div class="login-error">Could not read it: ${esc(e.message || e)}</div>`; return; }
    if (!found.actions.length && !found.takeaways.length) { out.innerHTML = '<div class="login-error">No “Next steps” or summary was found. Use the meeting notes rather than the raw transcript.</div>'; return; }
    const users = people();
    out.innerHTML = `<div class="section-divider">To-dos found (${found.actions.length})</div>${found.actions.map((a, i) => { const u = matchOwner(a.owner, users); return `<div class="ag-row"><input type="checkbox" data-nt="${i}" checked><span class="ag-row-text"><b>${esc(a.title)}</b><div class="mo-meta">${esc(a.owner)}${a.detail ? ' · ' + esc(a.detail) : ''}</div></span><select data-nt-owner="${i}">${ownerOptions(u?.email || '')}</select></div>`; }).join('')}
      <div class="form-row" style="margin-top:10px"><label>Due date for these to-dos</label><input type="date" id="ntDue" value="${plusDays(m.meeting_date, 7)}"></div>
      <div class="form-row"><label>Takeaways</label><textarea id="ntTake" rows="5">${esc(found.takeaways.join('\n'))}</textarea></div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="ntNext"> Also create next week's meeting with these takeaways</label>`;
    box.querySelector('#ntSave').disabled = false;
  };
  box.querySelector('#ntRead').addEventListener('click', read);
  box.querySelector('#ntFile').addEventListener('change', read);
  box.querySelector('#ntSave').addEventListener('click', () => {
    const due = box.querySelector('#ntDue').value || null; const takeaways = box.querySelector('#ntTake').value.trim(); const next = box.querySelector('#ntNext').checked;
    const rows = [...box.querySelectorAll('[data-nt]:checked')].map(c => { const a = found.actions[+c.dataset.nt]; const email = box.querySelector(`[data-nt-owner="${c.dataset.nt}"]`).value; const o = ownerFrom(email);
      return { meeting_type: typeOf(m), meeting_id: m.id, text: a.title + (a.detail ? ': ' + a.detail : ''), due_date: due, created_by: ctx.email?.() || null, owner_email: o.owner_email, owner_name: o.owner_name || a.owner || null }; });
    close();
    guard(async () => {
      for (const row of rows) await q('team_todos', 'insert', row);
      const sections = { ...(m.sections || {}), takeaways };
      await q('team_meetings', 'update', { sections, updated_at: new Date().toISOString() }, m.id);
      if (next) { const n = await q('team_meetings', 'insert', { meeting_type: typeOf(m), meeting_date: plusDays(m.meeting_date, 7), title: m.title, created_by: ctx.email?.() || null, sections: carryOver({ sections }, typeOf(m)) }); st.meetingId = n.id; }
    });
  });
}
