/**
 * Client-side API helper for Convenient Auto & Tire (CAT) Wholesale API
 * Server proxy routes:
 *   - GET  /api/cat/me               - Account verification
 *   - GET  /api/cat/tires            - Search tires by size, season, brand
 *   - GET  /api/cat/rims             - Search rims by diameter, width, bolt, vehicle
 *   - GET  /api/cat/items/:part_id   - Look up single item
 *   - GET  /api/cat/orders           - List wholesale orders
 *   - POST /api/cat/orders           - Place real order into Tire Guru
 *   - POST /api/cat/orders/:order_number/cancel - Cancel new order
 */

export async function checkCatAccount() {
  const res = await fetch('/api/cat/me');
  return res.json();
}

export async function searchCatTires(params = {}) {
  const query = new URLSearchParams();
  if (params.size) query.set('size', params.size);
  if (params.season) query.set('season', params.season);
  if (params.brand) query.set('brand', params.brand);
  if (params.in_stock != null) query.set('in_stock', String(params.in_stock));

  const res = await fetch(`/api/cat/tires?${query.toString()}`);
  return res.json();
}

export async function searchCatRims(params = {}) {
  const query = new URLSearchParams();
  if (params.diameter) query.set('diameter', String(params.diameter));
  if (params.width) query.set('width', String(params.width));
  if (params.bolt) query.set('bolt', params.bolt);
  if (params.year) query.set('year', String(params.year));
  if (params.make) query.set('make', params.make);
  if (params.model) query.set('model', params.model);
  if (params.q) query.set('q', params.q);
  if (params.in_stock != null) query.set('in_stock', String(params.in_stock));

  const res = await fetch(`/api/cat/rims?${query.toString()}`);
  return res.json();
}

export async function getCatItem(partId, size) {
  const query = size ? `?size=${encodeURIComponent(size)}` : '';
  const res = await fetch(`/api/cat/items/${encodeURIComponent(partId)}${query}`);
  return res.json();
}

export async function getCatOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.limit) query.set('limit', String(params.limit));

  const res = await fetch(`/api/cat/orders?${query.toString()}`);
  return res.json();
}

export async function placeCatOrder(orderData) {
  const res = await fetch('/api/cat/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderData),
  });
  return res.json();
}

export async function cancelCatOrder(orderNumber) {
  const res = await fetch(`/api/cat/orders/${encodeURIComponent(orderNumber)}/cancel`, {
    method: 'POST',
  });
  return res.json();
}
