// Product Archive (round 6, A3): finished or dropped products taken off the DTC board.
// Nothing is deleted: each row still opens the full product card, with its invoices, financials and inventory.
import { DTC_PHASES, PRODUCT_TYPES, PRODUCT_CATEGORIES, MANUFACTURERS } from '../dtc_constants.js';
import { formatDate } from '../utils.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const st = { q: '' };

export function renderDtcArchive(products, { onOpen, onRestore, costs } = {}) {
  const el = document.getElementById('dtcArchiveView');
  if (!el) return;
  const archived = products.filter(p => p.archived_at).sort((a, b) => String(b.archived_at).localeCompare(String(a.archived_at)));
  const q = st.q.trim().toLowerCase();
  const list = q ? archived.filter(p => [p.name, p.product_type, p.manufacturer, p.archived_reason].some(v => String(v || '').toLowerCase().includes(q))) : archived;
  const label = (arr, id) => arr.find(x => x.id === id)?.label || id || '—';

  el.innerHTML = `
    <div class="mo-note">Finished or dropped products live here so the <b>DTC Products</b> board only shows active work. Their numbers, invoices and inventory are kept. Open one to see its full card, or <b>Restore</b> it to the board. To archive a product, open it on the board and use <b>🗄 Archive</b>.</div>
    <div class="mo-filter"><input type="search" id="arcQ" placeholder="Search archived products" value="${esc(st.q)}"><span style="margin-left:auto;font-size:11px;color:var(--text3)">${list.length} of ${archived.length} archived</span></div>
    ${archived.length ? `<div class="table-freeze"><table class="list-table">
      <thead><tr><th>Product</th><th>Type</th><th>Category</th><th>Manufacturer</th><th>Last phase</th><th>Drop date</th><th>Units</th><th>Cost / unit</th><th>Archived</th><th>Reason</th><th></th></tr></thead>
      <tbody>${list.map(p => { const c = costs?.get(p.id); return `<tr data-arc-open="${p.id}">
        <td data-label="Product"><b>${esc(p.name)}</b></td>
        <td data-label="Type">${esc(label(PRODUCT_TYPES, p.product_type))}</td>
        <td data-label="Category">${esc(label(PRODUCT_CATEGORIES, p.category))}</td>
        <td data-label="Manufacturer">${esc(label(MANUFACTURERS, p.manufacturer))}</td>
        <td data-label="Last phase">${esc(label(DTC_PHASES, p.phase))}</td>
        <td data-label="Drop date" style="font-family:var(--mono);font-size:12px">${p.drop_date ? formatDate(p.drop_date) : '—'}</td>
        <td data-label="Units" style="font-family:var(--mono);font-size:12px">${p.units_received ?? p.units_ordered ?? p.units ?? '—'}</td>
        <td data-label="Cost / unit" style="font-family:var(--mono);font-size:12px">${c?.perUnit != null ? '$' + c.perUnit.toFixed(2) : '—'}</td>
        <td data-label="Archived" style="font-family:var(--mono);font-size:12px">${formatDate(String(p.archived_at).slice(0, 10))}</td>
        <td data-label="Reason" style="font-size:12px;color:var(--text2)">${esc(p.archived_reason || '—')}</td>
        <td><button class="btn btn-sm" data-arc-restore="${p.id}">↩ Restore</button></td>
      </tr>`; }).join('') || '<tr><td colspan="11" style="color:var(--text3)">No archived product matches.</td></tr>'}</tbody>
    </table></div>` : '<div style="text-align:center;color:var(--text3);padding:3rem;font-size:13px">No archived products yet.</div>'}`;

  el.querySelector('#arcQ')?.addEventListener('input', e => {
    st.q = e.target.value; const pos = e.target.selectionStart;
    renderDtcArchive(products, { onOpen, onRestore, costs });
    const n = document.getElementById('arcQ'); n?.focus(); try { n?.setSelectionRange(pos, pos); } catch { /* ignore */ }
  });
  el.querySelectorAll('[data-arc-open]').forEach(tr => tr.addEventListener('click', e => { if (!e.target.closest('[data-arc-restore]')) onOpen?.(tr.dataset.arcOpen); }));
  el.querySelectorAll('[data-arc-restore]').forEach(b => b.addEventListener('click', () => onRestore?.(b.dataset.arcRestore)));
}
