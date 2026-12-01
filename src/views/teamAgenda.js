// Team Meeting (round 6, A5): the weekly team meeting agenda inside the Hub.
// Sections: Operational alignment · Scorecard & Rocks review · To-dos · Issues · Wrap-up.
// To-dos and issues carry across meetings: open ones show in every meeting until they are done / solved.
import { supabase } from '../supabase.js';
import { formatDate } from '../utils.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

let ctx = null;            // { users(), email(), openScorecard(), mock }
let data = null;           // { meetings, todos, issues }
let loading = null;
const st = { meetingId: null, showDoneTodos: false, showSolved: false, err: '' };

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
  const { meetings, todos, issues } = data;
  if (!st.meetingId || !meetings.some(m => m.id === st.meetingId)) st.meetingId = meetings[0]?.id || null;
  const m = meetings.find(x => x.id === st.meetingId);

  const openTodos = todos.filter(t => !t.done_at).sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
  const prevDate = m ? meetings.filter(x => x.meeting_date < m.meeting_date)[0]?.meeting_date : null;
  const doneTodos = todos.filter(t => t.done_at && (!prevDate || t.done_at.slice(0, 10) > prevDate)).sort((a, b) => b.done_at.localeCompare(a.done_at));
  const openIssues = issues.filter(i => i.status === 'open').sort((a, b) => (b.priority - a.priority) || a.created_at.localeCompare(b.created_at));
  const closedIssues = issues.filter(i => i.status !== 'open').sort((a, b) => String(b.solved_at || '').localeCompare(String(a.solved_at || ''))).slice(0, 30);

  const meetingList = meetings.length ? meetings.map(x => `<button class="ag-meeting${x.id === st.meetingId ? ' active' : ''}" data-ag-pick="${x.id}"><b>${formatDate(x.meeting_date)}</b><span>${esc(x.title)}</span></button>`).join('') : '<div class="mo-meta" style="padding:8px">No meetings yet.</div>';

  const area = (field, label, hint, rows = 4) => `<div class="ag-sec"><div class="section-divider">${label}</div>${hint ? `<div class="mo-meta" style="margin:-4px 0 8px">${hint}</div>` : ''}<textarea class="ag-text" data-ag-field="${field}" rows="${rows}" placeholder="${esc(hint || label)}">${esc(m?.[field] || '')}</textarea></div>`;
  const todoRow = t => { const late = !t.done_at && t.due_date && t.due_date < today(); return `<div class="ag-row${t.done_at ? ' done' : ''}">
      <input type="checkbox" data-todo-done="${t.id}" ${t.done_at ? 'checked' : ''} aria-label="Done">
      <span class="ag-row-text">${esc(t.text)}</span>
      <span class="ag-row-meta">${esc(t.owner_name || '')}${t.due_date ? ` · <span style="color:${late ? 'var(--red)' : 'var(--text3)'}">due ${formatDate(t.due_date)}${late ? ' (late)' : ''}</span>` : ''}</span>
      <button class="btn btn-sm btn-ghost" data-todo-del="${t.id}" title="Delete">✕</button></div>`; };
  const issueRow = i => `<div class="ag-row${i.status !== 'open' ? ' done' : ''}">
      ${i.status === 'open' ? `<select data-issue-prio="${i.id}" title="Priority" class="ag-prio">${[[2, 'High'], [1, 'Med'], [0, 'Low']].map(([v, l]) => `<option value="${v}"${Number(i.priority) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>` : `<span class="ag-row-meta">${i.status === 'solved' ? '✓ Solved' : 'Dropped'}</span>`}
      <span class="ag-row-text"><b>${esc(i.title)}</b>${i.details ? `<div class="mo-meta">${esc(i.details)}</div>` : ''}${i.resolution ? `<div class="mo-meta">→ ${esc(i.resolution)}</div>` : ''}</span>
      <span class="ag-row-meta">${esc(i.owner_name || '')}</span>
      ${i.status === 'open' ? `<button class="btn btn-sm" data-issue-solve="${i.id}">Solved</button><button class="btn btn-sm btn-ghost" data-issue-drop="${i.id}" title="Drop this issue">Drop</button>` : `<button class="btn btn-sm btn-ghost" data-issue-reopen="${i.id}">Reopen</button>`}</div>`;

  el.innerHTML = `
    ${st.err ? `<div class="notes-display" style="border-left:3px solid var(--red);margin-bottom:10px">${esc(st.err)}</div>` : ''}
    <div class="ag-layout">
      <aside class="ag-side">
        <button class="btn btn-accent" id="agNew" style="width:100%">+ New meeting</button>
        <div class="ag-list">${meetingList}</div>
      </aside>
      <section class="ag-main">${!m ? `<div class="mo-note">Start the first meeting with <b>+ New meeting</b>. Each meeting has the same agenda: operational alignment, scorecard and rocks review, to-dos, issues and a wrap-up. To-dos and issues stay open across meetings until they are done.</div>` : `
        <div class="ag-head">
          <input type="date" id="agDate" value="${m.meeting_date}" aria-label="Meeting date">
          <input id="agTitle" value="${esc(m.title)}" aria-label="Meeting title">
          <span id="agSaved" class="mo-meta"></span>
          <button class="btn btn-sm btn-danger" id="agDelete" style="margin-left:auto">Delete meeting</button>
        </div>
        ${area('alignment', '1 · Operational alignment', 'Headlines from each area: sales, design, production, logistics, marketing. What changed, what is blocked, who needs what.', 5)}
        <div class="ag-sec"><div class="section-divider">2 · Scorecard &amp; Rocks review</div>
          <div class="mo-meta" style="margin:-4px 0 8px">Go through the numbers that are off track and the rocks at risk. Anything that needs a discussion becomes an issue below.</div>
          <button class="btn btn-sm" id="agOpenSc">Open Scorecard &amp; Rocks ↗</button>
          <textarea class="ag-text" data-ag-field="scorecard_notes" rows="3" placeholder="Notes from the scorecard review" style="margin-top:8px">${esc(m.scorecard_notes || '')}</textarea></div>
        <div class="ag-sec"><div class="section-divider">3 · To-dos <span style="font-weight:400;text-transform:none;letter-spacing:0">— ${openTodos.length} open</span></div>
          ${openTodos.map(todoRow).join('') || '<div class="mo-meta">No open to-dos.</div>'}
          <div class="ag-add"><input id="tdText" placeholder="New to-do"><select id="tdOwner">${ownerOptions('')}</select><input type="date" id="tdDue" aria-label="Due date"><button class="btn btn-sm btn-accent" id="tdAdd">Add</button></div>
          ${doneTodos.length ? `<details class="dtc-fold" ${st.showDoneTodos ? 'open' : ''} id="agDoneTodos"><summary>Done since the last meeting (${doneTodos.length})</summary><div class="dtc-fold-body">${doneTodos.map(todoRow).join('')}</div></details>` : ''}
        </div>
        <div class="ag-sec"><div class="section-divider">4 · Issues <span style="font-weight:400;text-transform:none;letter-spacing:0">— ${openIssues.length} open</span></div>
          <div class="mo-meta" style="margin:-4px 0 8px">Pick the most important ones first. Identify the real problem, discuss, solve: the answer is often a to-do.</div>
          ${openIssues.map(issueRow).join('') || '<div class="mo-meta">No open issues.</div>'}
          <div class="ag-add"><input id="isTitle" placeholder="New issue"><input id="isDetails" placeholder="Details (optional)"><select id="isOwner">${ownerOptions('')}</select><button class="btn btn-sm btn-accent" id="isAdd">Add</button></div>
          ${closedIssues.length ? `<details class="dtc-fold" ${st.showSolved ? 'open' : ''} id="agSolved"><summary>Solved or dropped (${closedIssues.length})</summary><div class="dtc-fold-body">${closedIssues.map(issueRow).join('')}</div></details>` : ''}
        </div>
        ${area('conclusion', '5 · Wrap-up', 'Decisions made, messages to send to the team or customers, meeting rating (1–10).', 3)}`}
      </section>
    </div>`;
  wire(el, m);
}

// ─── wiring ──────────────────────────────────────────────────────────────
function wire(el, m) {
  const me = ctx.email?.() || null;
  el.querySelector('#agNew')?.addEventListener('click', () => guard(async () => {
    const row = await q('team_meetings', 'insert', { meeting_date: today(), title: 'Weekly team meeting', created_by: me });
    st.meetingId = row.id;
  }));
  el.querySelectorAll('[data-ag-pick]').forEach(b => b.addEventListener('click', () => { st.meetingId = b.dataset.agPick; renderTeamAgenda(); }));
  el.querySelector('#agOpenSc')?.addEventListener('click', () => ctx.openScorecard?.());
  if (!m) return;

  // Text fields save when you leave them, without re-drawing the page (so typing is never interrupted).
  const saved = el.querySelector('#agSaved');
  const saveField = async (patch) => {
    saved.textContent = 'Saving…';
    try { await q('team_meetings', 'update', { ...patch, updated_at: new Date().toISOString() }, m.id); Object.assign(m, patch); saved.textContent = 'Saved ✓'; }
    catch (e) { saved.textContent = 'Not saved: ' + (e.message || e); saved.style.color = 'var(--red)'; }
  };
  el.querySelectorAll('[data-ag-field]').forEach(t => t.addEventListener('change', () => saveField({ [t.dataset.agField]: t.value })));
  el.querySelector('#agTitle').addEventListener('change', e => saveField({ title: e.target.value.trim() || 'Weekly team meeting' }));
  el.querySelector('#agDate').addEventListener('change', e => { if (e.target.value) guard(() => q('team_meetings', 'update', { meeting_date: e.target.value }, m.id)); });
  el.querySelector('#agDelete').addEventListener('click', () => {
    if (!confirm(`Delete the meeting of ${formatDate(m.meeting_date)}? Its notes are removed; to-dos and issues stay.`)) return;
    guard(async () => { await q('team_meetings', 'delete', null, m.id); st.meetingId = null; });
  });

  el.querySelector('#tdAdd').addEventListener('click', () => {
    const text = el.querySelector('#tdText').value.trim(); if (!text) return;
    guard(() => q('team_todos', 'insert', { meeting_id: m.id, text, due_date: el.querySelector('#tdDue').value || null, created_by: me, ...ownerFrom(el.querySelector('#tdOwner').value) }));
  });
  el.querySelector('#tdText').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('#tdAdd').click(); });
  el.querySelectorAll('[data-todo-done]').forEach(c => c.addEventListener('change', () => guard(() => q('team_todos', 'update', { done_at: c.checked ? new Date().toISOString() : null }, c.dataset.todoDone))));
  el.querySelectorAll('[data-todo-del]').forEach(b => b.addEventListener('click', () => { if (confirm('Delete this to-do?')) guard(() => q('team_todos', 'delete', null, b.dataset.todoDel)); }));

  el.querySelector('#isAdd').addEventListener('click', () => {
    const title = el.querySelector('#isTitle').value.trim(); if (!title) return;
    guard(() => q('team_issues', 'insert', { meeting_id: m.id, title, status: 'open', priority: 1, details: el.querySelector('#isDetails').value.trim() || null, created_by: me, ...ownerFrom(el.querySelector('#isOwner').value) }));
  });
  el.querySelector('#isTitle').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('#isAdd').click(); });
  el.querySelectorAll('[data-issue-prio]').forEach(s => s.addEventListener('change', () => guard(() => q('team_issues', 'update', { priority: Number(s.value) }, s.dataset.issuePrio))));
  el.querySelectorAll('[data-issue-solve]').forEach(b => b.addEventListener('click', () => {
    const resolution = prompt('How was it solved? (optional — e.g. the to-do that came out of it)');
    if (resolution === null) return;
    guard(() => q('team_issues', 'update', { status: 'solved', resolution: resolution.trim() || null, solved_at: new Date().toISOString() }, b.dataset.issueSolve));
  }));
  el.querySelectorAll('[data-issue-drop]').forEach(b => b.addEventListener('click', () => guard(() => q('team_issues', 'update', { status: 'dropped', solved_at: new Date().toISOString() }, b.dataset.issueDrop))));
  el.querySelectorAll('[data-issue-reopen]').forEach(b => b.addEventListener('click', () => guard(() => q('team_issues', 'update', { status: 'open', resolution: null, solved_at: null }, b.dataset.issueReopen))));
  el.querySelector('#agDoneTodos')?.addEventListener('toggle', e => { st.showDoneTodos = e.target.open; });
  el.querySelector('#agSolved')?.addEventListener('toggle', e => { st.showSolved = e.target.open; });
}
