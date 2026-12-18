import { supabase } from '../supabase.js';
import { setSuppliers, setCeoAccess } from '../suppliers.js';

/** Loads the supplier list for the signed-in person. Fails closed: on any error nobody sees real names. */
export async function loadSuppliers() {
  const [can, list, ceo] = await Promise.all([supabase.rpc('can_see_suppliers'), supabase.from('suppliers').select('*'), supabase.rpc('can_see_ceo')]);
  setCeoAccess(!ceo.error && ceo.data === true);
  const canSee = !can.error && can.data === true;
  let secret = [];
  if (canSee) { const res = await supabase.from('supplier_private').select('*'); if (!res.error) secret = res.data || []; }
  setSuppliers(list.error ? [] : (list.data || []), secret, canSee);
}

export async function saveDepositPct(code, pct) {
  const { error, data } = await supabase.from('suppliers').update({ deposit_pct: pct }).eq('code', code).select('code');
  if (error) throw error;
  if (!data?.length) throw new Error('You do not have permission to change payment terms.');
}
