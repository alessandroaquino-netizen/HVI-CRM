// Supplier names are restricted (Dec 15 meeting). No real name is written in the app's code: the list comes from the
// database, which only returns real names to people with the permission (migration_round7.sql). Everyone else gets code names.
import { MANUFACTURERS } from './dtc_constants.js';

let allowed = false;
let rules = [];                     // [{ code, pattern }] to recognise the supplier on an uploaded invoice

export const canSeeSuppliers = () => allowed;

/** rows: suppliers table; secret: supplier_private rows (empty unless permitted). Refills MANUFACTURERS in place. */
export function setSuppliers(rows, secret = [], canSee = false) {
  allowed = !!canSee;
  const real = new Map((allowed ? secret : []).map(s => [s.code, s]));
  MANUFACTURERS.splice(0, MANUFACTURERS.length, ...[...rows].sort((a, b) => a.sort_order - b.sort_order)
    .map(s => ({ id: s.code, label: real.get(s.code)?.real_name || s.alias })));
  rules = [...real.values()].filter(s => s.match_pattern).map(s => ({ code: s.code, pattern: new RegExp(s.match_pattern, 'i') }));
}

export const guessSupplier = text => rules.find(r => r.pattern.test(text))?.code || '';
export const supplierLabel = code => MANUFACTURERS.find(m => m.id === code)?.label || (code ? 'Supplier' : '');
