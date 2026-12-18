import { supabase } from '../supabase.js';
import { setSuppliers } from '../suppliers.js';

/** Loads the supplier list for the signed-in person. Fails closed: on any error nobody sees real names. */
export async function loadSuppliers() {
  const [can, list] = await Promise.all([supabase.rpc('can_see_suppliers'), supabase.from('suppliers').select('*')]);
  const canSee = !can.error && can.data === true;
  let secret = [];
  if (canSee) { const res = await supabase.from('supplier_private').select('*'); if (!res.error) secret = res.data || []; }
  setSuppliers(list.error ? [] : (list.data || []), secret, canSee);
}
