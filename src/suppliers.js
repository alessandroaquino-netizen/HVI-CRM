// Supplier names are restricted (Dec 15 meeting). No real name is written in the app's code: the list comes from the
// database, which only returns real names to people with the permission (migration_round7.sql). Everyone else gets code names.
import { MANUFACTURERS } from './dtc_constants.js';

let allowed = false;
let rules = [];
let terms = new Map();             // code → deposit % (null = no fixed terms)
let ceo = false;                     // [{ code, pattern }] to recognise the supplier on an uploaded invoice

export const canSeeSuppliers = () => allowed;
export const canSeeCeo = () => ceo;
export const setCeoAccess = v => { ceo = !!v; };
export const depositPctFor = code => (terms.has(code) && terms.get(code) != null ? Number(terms.get(code)) : null);
/** "40/60", "Paid in full" or "No fixed terms" — for the supplier's deposit percentage. */
export const termsLabel = pct => (pct == null ? 'No fixed terms' : pct >= 100 ? 'Paid in full' : `${pct}/${100 - pct}`);

/** rows: suppliers table; secret: supplier_private rows (empty unless permitted). Refills MANUFACTURERS in place. */
export function setSuppliers(rows, secret = [], canSee = false) {
  allowed = !!canSee;
  terms = new Map(rows.map(s => [s.code, s.deposit_pct]));
  const real = new Map((allowed ? secret : []).map(s => [s.code, s]));
  MANUFACTURERS.splice(0, MANUFACTURERS.length, ...[...rows].sort((a, b) => a.sort_order - b.sort_order)
    .map(s => ({ id: s.code, label: real.get(s.code)?.real_name || s.alias })));
  rules = [...real.values()].filter(s => s.match_pattern).map(s => ({ code: s.code, pattern: new RegExp(s.match_pattern, 'i') }));
}

export const guessSupplier = text => rules.find(r => r.pattern.test(text))?.code || '';
export const supplierLabel = code => MANUFACTURERS.find(m => m.id === code)?.label || (code ? 'Supplier' : '');
