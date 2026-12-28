// Page permissions: run through Vite so the app's own modules are used. Usage: node scripts/test-access.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { setMyAccess, canView, ALL_PAGE_IDS, ACCESS_CATALOG } = await vite.ssrLoadModule('/src/access.js');
  const as = (role, ...pages) => setMyAccess({ role, pages });
  as('member', 'dtcDashboard');
  assert.ok(canView('dtcDashboard')); assert.ok(!canView('dtcDashboardFinancials')); assert.ok(!canView('dtcFinancials')); assert.ok(!canView('teamAgenda'));
  as('member', 'dtcDashboard', 'dtcDashboardFinancials'); assert.ok(canView('dtcDashboardFinancials'));
  as('member', 'dtcDashboardFinancials'); assert.ok(!canView('dtcDashboardFinancials'), 'the section needs the page');
  as('member', 'teamScorecard'); assert.ok(!canView('teamAgenda')); as('member', 'teamAgenda'); assert.ok(canView('teamAgenda') && !canView('teamScorecard'));
  as('admin'); assert.ok(canView('dtcDashboardFinancials') && canView('teamAgenda'));
  assert.ok(!ALL_PAGE_IDS.includes('dtcDashboardFinancials')); assert.ok(ALL_PAGE_IDS.includes('teamAgenda'));
  assert.ok(ACCESS_CATALOG.find(m => m.module === 'Team').pages.some(p => p.label === 'Team Meeting'));
  const { upcomingEvents } = await vite.ssrLoadModule('/src/views/necaLeads.js');
  const ev = (start, end) => ({ start, end, name: start });
  const l = { events: [ev('2027-02-23', '2027-02-25'), ev('2027-01-25', '2027-01-27')] };
  assert.deepEqual(upcomingEvents(l, '2027-01-27').map(e => e.start), ['2027-01-25', '2027-02-23']);   // last day still counts, sorted
  assert.deepEqual(upcomingEvents(l, '2027-01-28').map(e => e.start), ['2027-02-23']); assert.deepEqual(upcomingEvents({}, '2027-01-01'), []);
  console.log('access and conferences: all checks passed');
} finally { await vite.close(); }
