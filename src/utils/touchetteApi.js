// ============================================================
// QuickRev - Groupe Touchette (DT Tire) API Client Service
// ============================================================

const PROXY_URL = import.meta.env.VITE_API_BASE_URL || '/api/touchette';

/**
 * 1. Search Tires (TireInquiry)
 * @param {Object} query - Criteria (size, manufacturer, partNumber, etc.)
 */
export async function searchDTTires(query = {}) {
  const productCriteria = {};
  if (query.size) productCriteria.size = query.size.replace(/\s+/g, '');
  if (query.manufacturer) productCriteria.manufacturer = query.manufacturer;
  if (query.partNumber) productCriteria.partNumber = query.partNumber;
  if (query.GTpartNumber) productCriteria.GTpartNumber = query.GTpartNumber;
  if (query.model) productCriteria.model = query.model;
  if (query.threePeakMountain) productCriteria.threePeakMountain = query.threePeakMountain;
  if (query.requestedQty) productCriteria.requestedQty = String(query.requestedQty);

  const res = await fetch(`${PROXY_URL}/tires`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      product: [productCriteria],
      rqmtCode: [
        { key: '001', value: 'E' }, // Delivery ETA & warehouse breakdown
        { key: '002', value: 'X' }, // Pricing (dealer cost, eco fee, MSRP)
      ],
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || json.data?.message || 'Failed to query DT Tire API');
  }
  return json.data?.product || [];
}

/**
 * 2. Search Wheels (WheelInquiry)
 * @param {Object} query - Wheel criteria (diameter, boltPattern, width, etc.)
 */
export async function searchDTWheels(query = {}) {
  const wheelCriteria = {};
  if (query.diameter) wheelCriteria.diameter = String(query.diameter);
  if (query.boltPattern) wheelCriteria.boltPattern = query.boltPattern;
  if (query.width) wheelCriteria.width = String(query.width);
  if (query.manufacturer) wheelCriteria.manufacturer = query.manufacturer;
  if (query.partNumber) wheelCriteria.partNumber = query.partNumber;
  if (query.GTpartNumber) wheelCriteria.GTpartNumber = query.GTpartNumber;
  if (query.requestedQty) wheelCriteria.requestedQty = String(query.requestedQty);

  const res = await fetch(`${PROXY_URL}/wheels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      product: [wheelCriteria],
      rqmtCode: [
        { key: '001', value: 'E' },
        { key: '002', value: 'X' },
      ],
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || json.data?.message || 'Failed to query DT Tire wheels');
  }
  return json.data?.product || [];
}

/**
 * 3. Place Order (PlaceOrder)
 * @param {Object} orderData - { purchaseOrder, pickup, items: [{ GTpartNumber, requestedQty }] }
 */
export async function placeDTOrder(orderData) {
  const { purchaseOrder = '', pickup = false, items = [] } = orderData;
  const rqmtCode = [{ key: 'PU', value: pickup ? 'Y' : 'N' }];

  const res = await fetch(`${PROXY_URL}/order/place`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      purchaseOrder,
      rqmtCode,
      product: items.map(item => ({
        GTpartNumber: item.GTpartNumber || item.gtPartNumber,
        requestedQty: String(item.requestedQty || item.quantity || 4),
      })),
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || json.data?.message || 'Failed to submit order to DT Tire');
  }
  return json.data;
}

/**
 * 4. Get Order Status (OrderStatus)
 * @param {string|null} orderNumber - Leave empty for last 20 orders, or specific order number
 */
export async function getDTOrderStatus(orderNumber = '') {
  const orderArray = orderNumber ? [{ orderNumber }] : [];

  const res = await fetch(`${PROXY_URL}/order/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      order: orderArray,
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || json.data?.message || 'Failed to fetch DT Tire order status');
  }
  return json.data?.order || [];
}
