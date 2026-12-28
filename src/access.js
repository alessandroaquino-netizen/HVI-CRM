import { canSeeSuppliers } from './suppliers.js';
// Catalog of grantable pages, grouped by module. `id` matches the sidebar `data-view` value.
export const ACCESS_CATALOG = [
  { module: 'Sales', pages: [
    { id: 'pipeline',          label: 'Pipeline' },
    { id: 'list',              label: 'All Leads' },
    { id: 'followups',         label: 'Follow-ups' },
    { id: 'leadDashboard',     label: 'Dashboard Lead Management' },
    { id: 'necaLeads',         label: 'Potential Leads' },
  ]},
  { module: 'Operations (B2B Projects)', pages: [
    { id: 'projects',          label: 'B2B Projects' },
    { id: 'projectsDashboard', label: 'Dashboard B2B Projects' },
  ]},
  { module: 'DTC Operations', pages: [
    { id: 'dtcProducts',       label: 'DTC Products' },
    { id: 'dtcCalendar',       label: 'DTC Calendar' },
    { id: 'dtcFinancials',     label: 'DTC Financials' },
    { id: 'dtcInvoices',       label: 'DTC Invoices' },
    { id: 'dtcDashboard',      label: 'DTC Dashboard' },
    // `parent` marks a section inside a page, not a page of its own: it only matters to people who can open the parent.
    { id: 'dtcDashboardFinancials', label: 'DTC Dashboard: financial summary and payments', parent: 'dtcDashboard' },
    { id: 'dtcInventory',      label: 'Inventory' },
    { id: 'dtcMarketing',      label: 'Marketing Ops' },
  ]},
  { module: 'Team', pages: [
    { id: 'teamScorecard',     label: 'Scorecard & Rocks' },
    { id: 'teamAgenda',        label: 'Team Meeting' },
  ]},
  { module: 'Resources', pages: [
    { id: 'disc',              label: 'DISC Guide' },
  ]},
];

export const ALL_PAGE_IDS = ACCESS_CATALOG.flatMap(m => m.pages.filter(p => !p.parent).map(p => p.id));

let myAccess = null;
let myEmailAddr = '';
export function setMyEmailAddr(e) { myEmailAddr = (e || '').toLowerCase(); }
export function getMyEmailAddr() { return myEmailAddr; }

export function setMyAccess(access) { myAccess = access; }
export function getMyAccess() { return myAccess; }
export function isAdmin() { return myAccess?.role === 'admin'; }
// Invoices carry supplier names everywhere, so the page needs the supplier permission as well (the database enforces it).

// Admins see every page plus Settings; members see only their granted pages.
export function canView(viewId) {
  if (!myAccess) return false;
  if (viewId === 'settings') return isAdmin();
  if (viewId === 'dtcInvoices' && !canSeeSuppliers()) return false;
  if (viewId === 'summary') return true;     // everyone sees the summary, limited to the areas they can open
  if (viewId === 'dtcArchive') return canView('dtcProducts');   // the archive goes with the product board
  if (viewId === 'dtcDashboardFinancials' && !canView('dtcDashboard')) return false;
  return isAdmin() || (myAccess.pages || []).includes(viewId);
}

export function firstAllowedView() {
  return ALL_PAGE_IDS.find(canView) || (isAdmin() ? 'settings' : 'summary');
}
