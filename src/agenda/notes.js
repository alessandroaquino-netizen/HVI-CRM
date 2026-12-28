// Turns meeting notes (Google Meet "Notes by Gemini", or any notes with a "Next steps" / "Action items" list) into proposed
// to-dos and takeaways. Rules only, no AI: nothing is saved until a person confirms it. Tested in scripts/test-agenda.mjs.

const clean = s => String(s || '').replace(/\\([\[\]*_])/g, '$1').replace(/\*\*/g, '').replace(/^#+\s*/, '').replace(/^\s*(?:[-*•○☐]|\d+[.)]|\[[ x]?\])\s+/i, '').trim();
const STOP = /^(details|transcript|full notes|want to see more|you should review|how is the quality|meeting records|attachments|invited)\b/i;
const HEAD = /^(next steps|action items|to-?dos?|summary|decisions|aligned|takeaways|key takeaways)\s*:?$/i;

export function parseNotes(text) {
  const lines = String(text || '').split(/\r?\n/).map(clean);
  const actions = [], decisions = [], summary = [];
  const seen = new Set();
  let mode = null;
  for (const line of lines) {
    if (!line) continue;
    const bare = line.replace(/[^\p{L}\p{N} :-]/gu, '').trim();
    if (HEAD.test(bare)) { const h = bare.toLowerCase(); mode = /next|action|to-?do/.test(h) ? 'actions' : /decision|aligned|takeaway/.test(h) ? 'decisions' : 'summary'; continue; }
    if (STOP.test(bare)) { mode = null; continue; }
    if (mode === 'actions') {
      const m = /^\[([^\]]+)\]\s*(.+)$/.exec(line) || /^([A-Z][\p{L}'/ &]{1,30}):\s+(.+)$/u.exec(line);
      const owner = m ? m[1].trim() : ''; const body = (m ? m[2] : line).trim();
      const title = /^([^:]{4,80}):\s+(.+)$/.exec(body);
      const item = { owner, title: title ? title[1].trim() : body, detail: title ? title[2].trim() : '' };
      const key = (item.owner + '|' + item.title).toLowerCase();
      if (item.title.length > 3 && !seen.has(key)) { seen.add(key); actions.push(item); }
    } else if (mode === 'decisions' || mode === 'summary') {
      const list = mode === 'decisions' ? decisions : summary;
      if (line.length > 25 && !seen.has(line.toLowerCase())) { seen.add(line.toLowerCase()); list.push(line); }
    }
  }
  return { actions, takeaways: (decisions.length ? decisions : summary).slice(0, 12) };
}

const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, '&');
/** word/document.xml → one line per paragraph. */
export function docxXmlToText(xml) {
  return (String(xml).match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(p => unxml((p.match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))).filter(t => t.trim()).join('\n');
}

/** Which system user is meant by an owner written in the notes (first name is enough when it is unique). */
export function matchOwner(name, users) {
  const n = String(name || '').trim().toLowerCase(); if (!n) return null;
  const exact = users.find(u => (u.full_name || '').toLowerCase() === n); if (exact) return exact;
  const first = users.filter(u => (u.full_name || '').toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]);
  return first.length === 1 ? first[0] : null;
}

// ─── week helpers for the agenda ───────────────────────────────────────
const iso = d => d.toISOString().slice(0, 10);
export const plusDays = (s, n) => iso(new Date(new Date(s + 'T00:00:00Z').getTime() + n * 86400000));
export const weekStart = s => plusDays(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7));
export const dropsInWeek = (products, date) => { const a = weekStart(date), b = plusDays(a, 6); return products.filter(p => p.drop_date && p.drop_date >= a && p.drop_date <= b); };

export const EMAIL_DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
export const DEFAULT_EMAILS = { mon: 'Product Drop Teaser', tue: 'FTF Email', wed: 'VIP Early Access', thu: 'Dropping Tomorrow', fri: 'Just Dropped', sat: '', sun: '' };

/** The two team meetings. Each has its own meetings, to-dos and issues; rows without a type are DTC (the first agenda). */
export const MEETING_TYPES = [{ id: 'dtc', label: 'DTC', title: 'DTC team meeting' }, { id: 'b2b', label: 'B2B', title: 'B2B team meeting' }];
export const typeOf = row => row?.meeting_type || 'dtc';

/** What a new meeting starts with: last week's "next drop" becomes this week's, the email rhythm repeats. */
export function carryOver(prev, type = 'dtc') {
  const s = prev?.sections || {};
  if (type === 'b2b') return { last_takeaways: s.takeaways || '' };
  return { drop_this: s.drop_next || '', email: { ...(s.email || DEFAULT_EMAILS) }, last_takeaways: s.takeaways || '' };
}
