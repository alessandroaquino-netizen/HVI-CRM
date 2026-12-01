import { supabase } from '../supabase.js';
import { sortBySize } from '../dtc_constants.js';

// ─── dtc_products mapping ─────────────────────────────────────────────────
export function rowToDtcProduct(r) {
  return {
    id:                         r.id,
    name:                       r.name                       || '',
    product_type:               r.product_type               || '',
    category:                   r.category                   || '',
    phase:                      r.phase                      || 'idea',
    manufacturer:               r.manufacturer               || '',
    priority:                   r.priority                   || '',
    drop_date:                  r.drop_date                  || '',
    figma_link:                 r.figma_link                 || '',
    tech_pack_link:             r.tech_pack_link             || '',
    deposit_50_paid:            r.deposit_50_paid            || false,
    final_50_paid:              r.final_50_paid              || false,
    est_cost:                   r.est_cost   != null ? Number(r.est_cost)   : null,
    units:                      r.units      != null ? Number(r.units)      : null,
    notes:                      r.notes                      || '',
    phase_changed_at:           r.phase_changed_at           || '',
    last_activity:              r.last_activity              || '',
    // v2 fields
    manufacturer_order_date:    r.manufacturer_order_date    || '',
    photographer_samples_sent:  r.photographer_samples_sent  || false,
    photographer_photos_approved: r.photographer_photos_approved || false,
    units_ordered:              r.units_ordered  != null ? Number(r.units_ordered)  : null,
    units_received:             r.units_received != null ? Number(r.units_received) : null,
    premarketing_started_at:    r.premarketing_started_at    || '',
    // shipping (migration_dtc_shipping.sql)
    carrier:                    r.carrier                    || '',
    tracking_number:            r.tracking_number            || '',
    shipped_date:               r.shipped_date               || '',
    estimated_delivery_date:    r.estimated_delivery_date    || '',
    fulfillment:                r.fulfillment                || 'own',
    relevant_links:             Array.isArray(r.relevant_links) ? r.relevant_links : [],
    quoted_production_weeks:    r.quoted_production_weeks != null ? Number(r.quoted_production_weeks) : null,
    production_started_on:      r.production_started_on      || '',
    production_finished_on:     r.production_finished_on     || '',
    tracking_status:            r.tracking_status            || '',
    tracking_status_detail:     r.tracking_status_detail     || '',
    tracking_eta:               r.tracking_eta               || '',
    tracking_location:          r.tracking_location          || '',
    tracking_events:            Array.isArray(r.tracking_events) ? r.tracking_events : [],
    tracking_delivered_at:      r.tracking_delivered_at      || '',
    tracking_checked_at:        r.tracking_checked_at        || '',
    archived_at:                r.archived_at                || '',
    archived_reason:            r.archived_reason            || '',
    created_at:                 r.created_at                 || '',
  };
}

function dtcProductToRow(p) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    name:                       p.name             || null,
    product_type:               p.product_type     || null,
    category:                   p.category         || null,
    phase:                      p.phase            || 'idea',
    manufacturer:               p.manufacturer     || null,
    priority:                   p.priority         || null,
    drop_date:                  p.drop_date        || null,
    figma_link:                 p.figma_link       || null,
    tech_pack_link:             p.tech_pack_link   || null,
    deposit_50_paid:            !!p.deposit_50_paid,
    final_50_paid:              !!p.final_50_paid,
    est_cost:   p.est_cost  != null && p.est_cost  !== '' ? parseFloat(p.est_cost)  : null,
    units:      p.units     != null && p.units     !== '' ? parseFloat(p.units)     : null,
    notes:                      p.notes            || null,
    phase_changed_at:           p.phase_changed_at || today,
    last_activity:              today,
    manufacturer_order_date:    p.manufacturer_order_date    || null,
    photographer_samples_sent:  !!p.photographer_samples_sent,
    photographer_photos_approved: !!p.photographer_photos_approved,
    units_ordered:  p.units_ordered  != null && p.units_ordered  !== '' ? parseFloat(p.units_ordered)  : null,
    units_received: p.units_received != null && p.units_received !== '' ? parseFloat(p.units_received) : null,
    premarketing_started_at:    p.premarketing_started_at || null,
    fulfillment:                p.fulfillment === 'dropship' ? 'dropship' : 'own',
    carrier:                    p.carrier          || null,
    tracking_number:            p.tracking_number  || null,
    shipped_date:               p.shipped_date     || null,
    estimated_delivery_date:    p.estimated_delivery_date || null,
  };
}

// ─── dtc_financials mapping ───────────────────────────────────────────────
export function rowToDtcFinancial(r) {
  return {
    id:                         r.id,
    dtc_product_id:             r.dtc_product_id             || null,
    product_name:               r.product_name               || '',
    manufacturer:               r.manufacturer               || '',
    order_number:               r.order_number               || '',
    invoice_number:             r.invoice_number             || '',
    deposit_amount:             r.deposit_amount   != null ? Number(r.deposit_amount)   : null,
    deposit_paid_date:          r.deposit_paid_date          || '',
    final_amount:               r.final_amount     != null ? Number(r.final_amount)     : null,
    final_paid_date:            r.final_paid_date            || '',
    notes:                      r.notes                      || '',
    // v2 fields
    paid_in_full:               r.paid_in_full               || false,
    full_payment_date:          r.full_payment_date          || '',
    expected_next_payment_date: r.expected_next_payment_date || '',
    photographer_fee:           r.photographer_fee  != null ? Number(r.photographer_fee)  : null,
    photographer_paid_date:     r.photographer_paid_date     || '',
    additional_payment_amount:  r.additional_payment_amount != null ? Number(r.additional_payment_amount) : null,
    additional_payment_note:    r.additional_payment_note    || '',
    additional_payment_date:    r.additional_payment_date    || '',
    created_at:                 r.created_at                 || '',
  };
}

function dtcFinancialToRow(f) {
  return {
    dtc_product_id:             f.dtc_product_id    || null,
    product_name:               f.product_name      || null,
    manufacturer:               f.manufacturer      || null,
    order_number:               f.order_number      || null,
    invoice_number:             f.invoice_number    || null,
    deposit_amount:             f.deposit_amount    != null && f.deposit_amount    !== '' ? parseFloat(f.deposit_amount)    : null,
    deposit_paid_date:          f.deposit_paid_date || null,
    final_amount:               f.final_amount      != null && f.final_amount      !== '' ? parseFloat(f.final_amount)      : null,
    final_paid_date:            f.final_paid_date   || null,
    notes:                      f.notes             || null,
    paid_in_full:               !!f.paid_in_full,
    full_payment_date:          f.full_payment_date          || null,
    expected_next_payment_date: f.expected_next_payment_date || null,
    photographer_fee:           f.photographer_fee  != null && f.photographer_fee  !== '' ? parseFloat(f.photographer_fee)  : null,
    photographer_paid_date:     f.photographer_paid_date     || null,
    additional_payment_amount:  f.additional_payment_amount != null && f.additional_payment_amount !== '' ? parseFloat(f.additional_payment_amount) : null,
    additional_payment_note:    f.additional_payment_note   || null,
    additional_payment_date:    f.additional_payment_date   || null,
  };
}

// ─── dtc_marketing mapping ────────────────────────────────────────────────
export function rowToDtcMarketing(r) {
  return {
    id:                r.id,
    dtc_product_id:    r.dtc_product_id || null,
    product_name:      r.product_name   || '',
    premarketing_start: r.premarketing_start || '',
    drop_date:         r.drop_date      || '',
    notes:             r.notes          || '',
    phase:             r.phase          || 'pre-marketing',
    created_at:        r.created_at     || '',
  };
}

// ─── CRUD ─────────────────────────────────────────────────────────────────
export async function fetchDtcProducts() {
  const { data, error } = await supabase.from('dtc_products').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(rowToDtcProduct);
}

export async function saveDtcProduct(product, editingId = null) {
  const row = dtcProductToRow(product);
  if (editingId) {
    const { error } = await supabase.from('dtc_products').update(row).eq('id', editingId);
    if (error) throw error;
    return editingId;
  } else {
    const { data, error } = await supabase.from('dtc_products').insert(row).select('id').single();
    if (error) throw error;
    return data.id;
  }
}

export async function updateDtcPhase(id, phase) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from('dtc_products').update({ phase, phase_changed_at: today, last_activity: today }).eq('id', id);
  if (error) throw error;
  // Actual production time is recorded as the product moves: it enters production, then leaves it.
  if (phase === 'production') await supabase.from('dtc_products').update({ production_started_on: today }).eq('id', id).is('production_started_on', null);
  if (phase === 'shipping' || phase === 'warehouse') await supabase.from('dtc_products').update({ production_finished_on: today }).eq('id', id).is('production_finished_on', null).not('production_started_on', 'is', null);
}

// Manufacturer quote and the actual production dates, edited by hand when the phase moves did not capture them.
export async function saveProductionTimes(id, { quoted_production_weeks, production_started_on, production_finished_on }) {
  const row = {
    quoted_production_weeks: quoted_production_weeks === '' || quoted_production_weeks == null ? null : Number(quoted_production_weeks),
    production_started_on: production_started_on || null, production_finished_on: production_finished_on || null,
  };
  const { error } = await supabase.from('dtc_products').update(row).eq('id', id);
  if (error) throw error;
}

// Saves the shipping fields; `phase` (optional) moves the product at the same time, e.g. production → shipping.
export async function saveDtcShipping(id, fields, phase = null) {
  const today = new Date().toISOString().slice(0, 10);
  const row = {
    carrier:                 fields.carrier                 || null,
    tracking_number:         (fields.tracking_number || '').trim() || null,
    shipped_date:            fields.shipped_date            || null,
    estimated_delivery_date: fields.estimated_delivery_date || null,
    last_activity: today,
  };
  if (phase) { row.phase = phase; row.phase_changed_at = today; }
  const { error } = await supabase.from('dtc_products').update(row).eq('id', id);
  if (error) throw error;
}

export async function updateDtcDropDate(id, date) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from('dtc_products').update({ drop_date: date || null, last_activity: today }).eq('id', id);
  if (error) throw error;
}

export async function startPremarketing(id) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from('dtc_products').update({ premarketing_started_at: today, last_activity: today }).eq('id', id);
  if (error) throw error;
  // Also create a marketing record
  const prod = (await supabase.from('dtc_products').select('name,drop_date').eq('id', id).single()).data;
  if (prod) {
    await supabase.from('dtc_marketing').insert({ dtc_product_id: id, product_name: prod.name, drop_date: prod.drop_date, premarketing_start: today });
  }
}

export async function deleteDtcProduct(id) {
  const { error } = await supabase.from('dtc_products').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchDtcFinancials() {
  const { data, error } = await supabase.from('dtc_financials').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(rowToDtcFinancial);
}

export async function saveDtcFinancial(financial, editingId = null) {
  const row = dtcFinancialToRow(financial);
  if (editingId) {
    const { error } = await supabase.from('dtc_financials').update(row).eq('id', editingId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('dtc_financials').insert(row);
    if (error) throw error;
  }
}

export async function deleteDtcFinancial(id) {
  const { error } = await supabase.from('dtc_financials').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchDtcMarketing() {
  const { data, error } = await supabase.from('dtc_marketing').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(rowToDtcMarketing);
}

// ─── dtc_product_variants (size/SKU breakdown) ────────────────────────────
function rowToDtcVariant(r) {
  return {
    id:               r.id,
    dtc_product_id:   r.dtc_product_id,
    option_label:     r.option_label || '',
    sku:              r.sku || '',
    price:            r.price            != null ? Number(r.price)            : null,
    compare_at_price: r.compare_at_price != null ? Number(r.compare_at_price) : null,
    cost_per_item:    r.cost_per_item    != null ? Number(r.cost_per_item)    : null,
    units_ordered:    r.units_ordered    != null ? Number(r.units_ordered)    : null,
    units_received:   r.units_received   != null ? Number(r.units_received)   : null,
  };
}

export async function fetchDtcVariants() {
  const { data, error } = await supabase.from('dtc_product_variants').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return sortBySize((data || []).map(rowToDtcVariant));
}

export function variantsForProduct(all, productId) {
  return all.filter(v => v.dtc_product_id === productId);
}

// rows: [{ option_label, sku, price, compare_at_price, cost_per_item, units_ordered, units_received }]
// Replaces the full variant set for a product — simplest correct approach for a small,
// freely add/remove-able list edited as a whole from one form.
export async function saveDtcVariants(productId, rows) {
  const { error: delError } = await supabase.from('dtc_product_variants').delete().eq('dtc_product_id', productId);
  if (delError) throw delError;
  if (!rows.length) return;
  const payload = rows.map(r => ({
    dtc_product_id:   productId,
    option_label:     r.option_label || 'Default',
    sku:              r.sku || null,
    price:            r.price            !== '' && r.price            != null ? parseFloat(r.price)            : null,
    compare_at_price: r.compare_at_price !== '' && r.compare_at_price != null ? parseFloat(r.compare_at_price) : null,
    cost_per_item:    r.cost_per_item    !== '' && r.cost_per_item    != null ? parseFloat(r.cost_per_item)    : null,
    units_ordered:    r.units_ordered    !== '' && r.units_ordered    != null ? parseFloat(r.units_ordered)    : null,
    units_received:   r.units_received   !== '' && r.units_received   != null ? parseFloat(r.units_received)   : null,
  }));
  const { error } = await supabase.from('dtc_product_variants').insert(payload);
  if (error) throw error;
}

export async function copyDtcVariants(fromProductId, toProductId) {
  const { data, error } = await supabase.from('dtc_product_variants').select('*').eq('dtc_product_id', fromProductId);
  if (error) throw error;
  if (!data || !data.length) return;
  const payload = data.map(({ id, created_at, ...rest }) => ({ ...rest, dtc_product_id: toProductId }));
  const { error: insError } = await supabase.from('dtc_product_variants').insert(payload);
  if (insError) throw insError;
}

export function subscribeToDtc(supabaseClient, onChange) {
  return supabaseClient
    .channel('dtc-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dtc_products' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dtc_financials' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dtc_marketing' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dtc_product_variants' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dtc_inventory' }, onChange)
    .subscribe();
}

// Adds or updates size/SKU rows by SKU code; never deletes what is already there (unlike the manual editor, which replaces the set).
export async function upsertVariantsBySku(productId, rows) {
  const { data: existing, error } = await supabase.from('dtc_product_variants').select('id,sku').eq('dtc_product_id', productId);
  if (error) throw error;
  const bySku = new Map((existing || []).filter(v => v.sku).map(v => [v.sku, v.id]));
  let added = 0, updated = 0;
  for (const r of rows) {
    const patch = { option_label: r.option_label || 'Default', sku: r.sku || null, units_ordered: r.units_ordered ?? null };
    if (r.sku && bySku.has(r.sku)) { const u = await supabase.from('dtc_product_variants').update(patch).eq('id', bySku.get(r.sku)); if (u.error) throw u.error; updated++; }
    else { const i = await supabase.from('dtc_product_variants').insert({ dtc_product_id: productId, ...patch }); if (i.error) throw i.error; added++; }
  }
  return { added, updated };
}

// Any number of labelled links per product (Drive folder, photos, SOP…); only http(s) links are kept.
// Archive (round 6): the product leaves the board; financials, invoices, inventory and variants stay linked to it.
export async function archiveDtcProduct(id, reason) {
  const { error } = await supabase.from('dtc_products').update({ archived_at: new Date().toISOString(), archived_reason: (reason || '').trim() || null }).eq('id', id);
  if (error) throw error;
}
export async function restoreDtcProduct(id) {
  const { error } = await supabase.from('dtc_products').update({ archived_at: null, archived_reason: null }).eq('id', id);
  if (error) throw error;
}

export async function saveRelevantLinks(id, links) {
  const clean = links.filter(l => /^https?:\/\//i.test(l.url)).map(l => ({ label: l.label || l.url, url: l.url }));
  const { error } = await supabase.from('dtc_products').update({ relevant_links: clean }).eq('id', id);
  if (error) throw error;
}
