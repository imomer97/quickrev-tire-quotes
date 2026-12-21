// ========== ENVIRONMENTAL FEE ==========
// $4.50 per tire — added to wholesale cost, NOT shown separately on sale price
export const ENV_FEE_PER_TIRE = 4.50;

// ========== MARKUP ==========
export const MARKUP_PER_TIRE = 10.00;

// ========== PRICING MODE (retail / B2B) & MARKUP SETTINGS ==========
// Global pricing configuration:
// - `wholesale` (B2B toggle on the search page) halves the markup for business
//   pricing. Purchase cost (wholesale + env fee) is NEVER modified.
// - `markup` defines the standard markup applied to computed prices: either a
//   flat dollar rate (default $10/tire) or a percentage of the purchase cost.
//   Per-item markup overrides on item cards always win over this.
// Managed from the Settings page + quote toolbar.
export const DEFAULT_PRICING_CONFIG = {
  wholesale: false,
  markup: { type: 'flat', value: MARKUP_PER_TIRE },   // type: 'flat' | 'percent'
  distributorMarkups: {},                           // { [distributorId]: { type: 'flat' | 'percent', value: number } }
};

let pricingConfig = { ...DEFAULT_PRICING_CONFIG, markup: { ...DEFAULT_PRICING_CONFIG.markup }, distributorMarkups: {} };

export function getPricingConfig() {
  return pricingConfig;
}

export function setPricingConfig(next) {
  pricingConfig = {
    ...pricingConfig,
    ...(next || {}),
    markup: { ...pricingConfig.markup, ...((next && next.markup) || {}) },
    distributorMarkups: (next && next.distributorMarkups !== undefined)
      ? next.distributorMarkups
      : (pricingConfig.distributorMarkups || {}),
  };
}

/**
 * The effective markup for an item: per-item override > per-distributor rule >
 * global markup setting (flat $ or % of purchase cost). In B2B (wholesale) mode
 * the result is halved. Purchase cost itself is never touched.
 */
export function getEffectiveMarkup(purchaseCost, item) {
  let markup;
  if (item && item.markupOverride != null && Number.isFinite(parseFloat(item.markupOverride))) {
    markup = parseFloat(item.markupOverride);
  } else {
    const distRule = item && item.distributorId && pricingConfig.distributorMarkups
      ? pricingConfig.distributorMarkups[item.distributorId]
      : null;
    const cfg = (distRule && distRule.type) ? distRule : pricingConfig.markup;
    markup = cfg.type === 'percent'
      ? purchaseCost * (parseFloat(cfg.value) || 0) / 100
      : (parseFloat(cfg.value) || 0);
  }
  return pricingConfig.wholesale ? markup / 2 : markup;
}

// ========== HST NS ==========
export const HST_RATE = 0.14;

// ========== INSTALLATION RATES (from calculator) ==========
// Off-rims installation for NEW tires purchased from QuickRev
// Base rates by vehicle type
export const VEHICLE_BASE_RATES = {
  sedan: 22.50,
  miniSuv: 26.25,
  lsSuv: 28.75,
  truck: 31.25,
  cargo: 35.00,
};

// Aspect ratio surcharge (lower = wider tire = harder to mount)
export const ASPECT_SURCHARGE = {
  40: 1.25,
  35: 3.75,
  30: 7.50,
  25: 12.50,
};

// Width surcharge: $1.25 per 10mm step above 235mm
export const WIDTH_STEP = 10; // mm
export const WIDTH_SURCHARGE_PER_STEP = 1.25;
export const WIDTH_BASE = 235; // mm - no surcharge below this

// Rim size surcharge: $1.25 per inch above 18"
export const RIM_SURCHARGE_PER_INCH = 1.25;
export const RIM_BASE = 18; // inches - no surcharge below this

// QuickRev discount when buying tires from us
export const QUICKREV_DISCOUNT = 0.10; // 10% off installation

// ========== VEHICLE TYPE LABELS ==========
export const VEHICLE_LABELS = {
  sedan: 'Sedan',
  miniSuv: 'Mini SUV',
  lsSuv: 'Large SUV',
  truck: 'Truck',
  cargo: 'Cargo Van',
};

// ========== SEASONS ==========
export const SEASONS = ['All-Season', 'Winter', 'All-Weather', 'All-Terrain', 'Rugged Terrain', 'None'];

// ========== PRODUCT CATEGORIES ==========
// The app handles tires, wheels/rims (steel & alloy), and general auto parts.
// Non-tire items carry category 'wheel' or 'part'; tires default to 'tire'
// (legacy items with no category are treated as tires).
export const CATEGORIES = {
  tire: 'Tires',
  wheel: 'Wheels / Rims',
  part: 'Auto Parts',
  service: 'Service',
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES);

/** Category of an item; unknown/legacy items are tires */
export function getCategory(item) {
  return item && CATEGORIES[item.category] ? item.category : 'tire';
}

/** Non-tire items never carry a season — the filter should skip them entirely */
export function isSeasonApplicable(item) {
  const cat = getCategory(item);
  return cat === 'tire' || cat === 'service';
}

// ========== DISTRIBUTORS ==========
export const DISTRIBUTORS = [
  { id: 'canadaTire', name: 'Canada Tire', hasApi: true },
  { id: 'dtTire', name: 'DT Tire (Groupe Touchette)', hasApi: true },
  { id: 'convenient', name: 'Convenient Auto & Tire', hasApi: true },
  { id: 'starTires', name: 'Star Tires LTD', hasApi: false },
];

// ========== TIRE TIERS ==========
export const TIERS = {
  premium: 'Premium',
  midRange: 'Mid-Range',
  affordable: 'Affordable',
};

// ========== DISTRIBUTOR BRAND MAPPING ==========
export const DISTRIBUTOR_BRANDS = {
  canadaTire: {
    premium: ['Nexen', 'Cooper', 'Vredestein', 'Pirelli', 'Michelin', 'Bridgestone', 'Continental', 'Goodyear'],
    midRange: ['Kenda Tire', 'Hankook', 'Falken', 'Kumho', 'Toyo'],
    affordable: ['Ovation', 'Minerva', 'Boto', 'Westlake', 'Linglong', 'Triangle'],
  },
  dtTire: {
    premium: ['Michelin', 'BFGoodrich', 'Uniroyal', 'Bridgestone', 'Firestone', 'Continental', 'General', 'Pirelli', 'Yokohama', 'Toyo', 'Goodyear', 'Dunlop'],
    midRange: ['Nexen', 'Kumho', 'Falken', 'Cooper', 'GT Radial', 'Maxxis', 'Laufenn', 'Hercules'],
    affordable: ['Starfire', 'Ironman', 'Roadx', 'Sailun', 'Supermax', 'Presa'],
  },
  starTires: {
    premium: ['Yokohama', 'Kumho'],
    midRange: ['Radar Dimax'],
    affordable: ['Lanvigator', 'Joyroad', 'BOTO'],
  },
  convenient: {
    affordable: ['BOTO', 'Winda', 'Haida', 'Lanvigator'],
  },
};

// ========== PRICING CALCULATION ==========

/**
 * TPMS sensor programming: a flat per-sensor fee, independent of the tire
 * installation rate logic (which scales by tire size/vehicle). Detected from
 * the item's brand/model/size naming so no special category is required.
 */
export const TPMS_PROGRAM_FEE = 20.00;

export function isTpmsItem(item) {
  if (!item) return false;
  const hay = `${item.brand || ''} ${item.model || ''} ${item.size || ''}`.toUpperCase();
  return hay.includes('TPMS');
}

/**
 * Per-item installation fee override (set in the card edit form). Falls back
 * to TPMS flat fee, then the size-based tire installation rate.
 */
export function getInstallFeeForItem(item, parsed, vehicleType, buyFromQuickRev) {
  if (item && item.installFee != null && item.installFee !== '') {
    const v = parseFloat(item.installFee);
    if (Number.isFinite(v)) return v;
  }
  if (isTpmsItem(item)) return TPMS_PROGRAM_FEE;
  if (!parsed) return 0;
  return calculateInstallationPerTire(parsed.width, parsed.aspect, parsed.rim, vehicleType, buyFromQuickRev);
}

/**
 * Calculate the purchase cost.
 * The environmental fee is a TIRE fee — wheels and auto parts do not carry it.
 */
export function calculatePurchaseCost(wholesale, item) {
  const w = parseFloat(wholesale) || 0;
  return w + (getCategory(item) === 'tire' ? ENV_FEE_PER_TIRE : 0);
}

/**
 * Calculate the retail tire price before HST (tire only)
 * purchase cost + markup
 */
export function calculateRetailPrice(wholesale, item) {
  const purchaseCost = calculatePurchaseCost(wholesale, item);
  // Markup only — purchase cost is never modified by pricing settings
  return purchaseCost + getEffectiveMarkup(purchaseCost, item);
}

/**
 * Calculate HST on the retail price (tire only)
 */
export function calculateHST(wholesale) {
  const retailPrice = calculateRetailPrice(wholesale);
  return retailPrice * HST_RATE;
}

/**
 * Calculate total tire price (retail + HST) per tire
 * Does NOT include installation
 */
export function calculateTireTotal(wholesale) {
  const retailPrice = calculateRetailPrice(wholesale);
  const hst = retailPrice * HST_RATE;
  return retailPrice + hst;
}

/**
 * Calculate installation cost per tire
 * @param {number} width - tire width in mm (e.g., 205)
 * @param {number} aspect - aspect ratio (e.g., 55)
 * @param {number} rim - rim diameter in inches (e.g., 16)
 * @param {string} vehicleType - key from VEHICLE_BASE_RATES
 * @param {boolean} buyFromQuickRev - apply 10% discount?
 */
export function calculateInstallationPerTire(width, aspect, rim, vehicleType, buyFromQuickRev = false) {
  const baseRate = VEHICLE_BASE_RATES[vehicleType] || VEHICLE_BASE_RATES.sedan;

  // Aspect surcharge (only for low aspect ratios)
  let aspectSurcharge = 0;
  const sortedAspects = Object.keys(ASPECT_SURCHARGE).map(Number).sort((a, b) => b - a);
  for (const a of sortedAspects) {
    if (aspect <= a) {
      aspectSurcharge = ASPECT_SURCHARGE[a];
    }
  }

  // Width surcharge (only above 235mm)
  let widthSurcharge = 0;
  if (width > WIDTH_BASE) {
    const steps = Math.ceil((width - WIDTH_BASE) / WIDTH_STEP);
    widthSurcharge = steps * WIDTH_SURCHARGE_PER_STEP;
  }

  // Rim surcharge (only above 18")
  let rimSurcharge = 0;
  if (rim > RIM_BASE) {
    const inchesAbove = rim - RIM_BASE;
    rimSurcharge = inchesAbove * RIM_SURCHARGE_PER_INCH;
  }

  const subtotal = baseRate + aspectSurcharge + widthSurcharge + rimSurcharge;

  // Apply QuickRev discount if buying tires from us
  if (buyFromQuickRev) {
    return subtotal * (1 - QUICKREV_DISCOUNT);
  }
  return subtotal;
}

/**
 * NEW: Calculate tire + installation BEFORE tax
 * Both are taxable in Nova Scotia
 * @param {number} wholesale - tire wholesale price
 * @param {number} width - tire width in mm
 * @param {number} aspect - aspect ratio
 * @param {number} rim - rim diameter in inches
 * @param {string} vehicleType - vehicle type key
 * @param {boolean} buyFromQuickRev - apply discount?
 * @returns {number} sum of retail tire price + installation (pre-HST)
 */
export function calculateTotalPreTax(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev = false) {
  const retailPrice = calculateRetailPrice(wholesale);
  const installPerTire = calculateInstallationPerTire(width, aspect, rim, vehicleType, buyFromQuickRev);
  return retailPrice + installPerTire;
}

/**
 * NEW: Calculate HST on combined tire + installation
 * @param {number} wholesale - tire wholesale price
 * @param {number} width - tire width in mm
 * @param {number} aspect - aspect ratio
 * @param {number} rim - rim diameter in inches
 * @param {string} vehicleType - vehicle type key
 * @param {boolean} buyFromQuickRev - apply discount?
 * @returns {number} HST amount
 */
export function calculateTotalHST(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev = false) {
  const totalPreTax = calculateTotalPreTax(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev);
  return totalPreTax * HST_RATE;
}

/**
 * NEW: Calculate final price per tire including installation + HST
 * This is the price to show the customer
 * @param {number} wholesale - tire wholesale price
 * @param {number} width - tire width in mm
 * @param {number} aspect - aspect ratio
 * @param {number} rim - rim diameter in inches
 * @param {string} vehicleType - vehicle type key
 * @param {boolean} buyFromQuickRev - apply discount?
 * @returns {number} final price with tax
 */
export function calculateTotalWithTax(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev = false) {
  const preTax = calculateTotalPreTax(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev);
  const hst = calculateTotalHST(wholesale, width, aspect, rim, vehicleType, buyFromQuickRev);
  return preTax + hst;
}

/**
 * Parse a wheel/rim size string into components.
 * Accepts common formats: "22X9.5 40 6X132 74.5MM", "17x7.5 ET42", "18x8".
 * Returns { diameter, width, offset, boltPattern } (missing values undefined).
 */
export function parseWheelSize(sizeStr) {
  if (!sizeStr) return null;
  const s = String(sizeStr).toLowerCase().replace(/mm/g, ' ');
  const diameter = parseFloat((s.match(/(\d{1,2}(?:\.\d+)?)\s*[x×-]\s*\d/) || [])[1]);
  const width = parseFloat((s.match(/\d\s*[x×-]\s*(\d{1,2}(?:\.\d+)?)/) || [])[1]);
  // Offset: explicit "ET39"/"offset 39", or a standalone 1-3 digit group (the
  // legacy format "22X9.5 40 6X132 74.5MM" puts the bare offset after the
  // diameter×width). Only when no et/offset keyword exists, take the first
  // standalone number ≥ 3 chars after the size — values like 67.10 (hub bore)
  // or 114.3 (bolt circle) are decimals > 3 digits or have a dot, so they don't
  // match. Number.isFinite guards NaN so a missing offset never renders "ETNaN".
  let offset = null;
  const offsetMatch = s.match(/(?:et|off(?:set)?)\s*[-+]?\s*(\d{1,3}(?:\.\d+)?)/);
  if (offsetMatch) {
    offset = parseFloat(offsetMatch[1]);
  } else {
    const bare = s.match(/(?:^|\s)(\d{1,3})(?=\s|$)/);
    if (bare) offset = parseInt(bare[1], 10);
  }
  const bolt = (s.match(/(\d\s*[x×]\s*\d{2,3}(?:\.\d+)?)/) || [])[1]
    // Also accept bolt patterns written with a dash: "5-114.3"
    || (s.match(/\b(\d\s*-\s*\d{2,3}(?:\.\d+)?)/) || [])[1];
  if (!diameter && !width && offset == null && !bolt) return null;
  return { diameter, width, offset, boltPattern: bolt };
}

/**
 * Parse tire size string into components.
 * Accepts all common formats: "205/55R16", "20555R16", "2055516",
 * "2,355,019" (comma-separated digits), "2355019".
 */
export function parseTireSize(sizeStr) {
  if (!sizeStr) return null;
  const compact = String(sizeStr).toUpperCase().replace(/[^0-9]/g, '');
  const match = compact.match(/^(\d{3})(\d{2,3})(\d{2})$/);
  if (!match) return null;
  return {
    width: parseInt(match[1], 10),
    aspect: parseInt(match[2], 10),
    rim: parseInt(match[3], 10),
  };
}

/**
 * Get tier for a brand within a distributor
 */
export function getTierForBrand(distributorId, brand) {
  const brands = DISTRIBUTOR_BRANDS[distributorId];
  if (!brands) return 'affordable';
  for (const [tier, brandList] of Object.entries(brands)) {
    if (brandList.includes(brand)) return tier;
  }
  return 'affordable';
}

/**
 * Format currency
 */
export function formatCurrency(value) {
  const n = typeof value === 'number' ? value : parseFloat(value);
  return `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
}

/**
 * Format a product's size string for display.
 * Tires are shown in standard tire notation;
 * wheels parse their spec so pages can render "22x9.5 6x132 74.5mm" etc.
 * Parts/fallbacks are shown as-is, upper-cased.
 */
export function formatSize(sizeStr, item) {
  const cat = getCategory(item);
  if (cat === 'wheel') {
    const w = parseWheelSize(sizeStr);
    if (!w) return sizeStr.toUpperCase();
    const parts = [];
    // Diameter x width first (most visible)
    if (w.diameter != null && w.width != null) parts.push(`${w.diameter}×${w.width}`);
    else if (w.diameter != null) parts.push(String(w.diameter));
    else if (w.width != null) parts.push(String(w.width));
    if (w.offset != null && Number.isFinite(w.offset)) parts.push(`ET${w.offset}`);
    if (w.boltPattern) parts.push(w.boltPattern);
    return parts.join(' ').toUpperCase();
  }
  return sizeStr ? sizeStr.toUpperCase() : '';
}

/**
 * Metric equivalent of an imperial (flotation) tire size, e.g.
 * "35X12.50R20" → "318/65R20". Returns null for non-imperial sizes.
 * Conversion: width_mm = width_in * 25.4; sidewall = (OD − rim) / 2;
 * aspect = sidewall / width_mm * 100 (rounded to nearest 5); rim = rim_in.
 */
export function imperialToMetric(sizeStr) {
  if (!sizeStr) return null;
  const m = String(sizeStr).toUpperCase().replace(/\s/g, '').match(/^(\d{1,2}(?:\.\d{1,2})?)[X\/](\d{1,2}(?:\.\d{1,2})?)(?:R|LT)?(\d{2})$/);
  if (!m) return null;
  const od = parseFloat(m[1]);       // overall diameter (in)
  const widthIn = parseFloat(m[2]); // section width (in)
  const rim = parseInt(m[3], 10);
  if (!Number.isFinite(od) || !Number.isFinite(widthIn) || !rim) return null;
  const widthMm = Math.round(widthIn * 25.4);
  const sidewallIn = (od - rim) / 2;
  let aspect = Math.round((sidewallIn * 25.4) / widthMm * 100 / 5) * 5;
  aspect = Math.min(Math.max(aspect, 20), 100);
  return `${widthMm}/${aspect}R${rim}`;
}

// ========== SALE PRICING ==========

/**
 * Regular price: an explicit per-tire price override (set via edit / bulk edit),
 * otherwise the standard wholesale + env fee + markup retail price.
 */
export function getRegularPrice(tire) {
  if (tire && tire.isFree) return 0;
  // Service items (e.g. installation-only quotes) price themselves directly
  if (tire && getCategory(tire) === 'service') return parseFloat(tire.price) || 0;
  const priceOverride = parseFloat(tire.price);
  if (Number.isFinite(priceOverride) && priceOverride > 0) return priceOverride;
  return calculateRetailPrice(tire.wholesale, tire);
}

/**
 * Sale status: salePrice applies only between saleStart and saleEnd (inclusive).
 * When it expires, the regular price takes over automatically.
 */
export function getSaleInfo(tire) {
  const salePrice = typeof tire.salePrice === 'number' && tire.salePrice > 0 ? tire.salePrice : null;
  if (!salePrice) return { saleActive: false, salePrice: null, saleStart: null, saleEnd: null };
  const now = new Date();
  const start = tire.saleStart ? new Date(tire.saleStart) : null;
  const end = tire.saleEnd ? new Date(tire.saleEnd) : null;
  const started = !start || start <= now;
  const notEnded = !end || now <= end;
  return { saleActive: started && notEnded, salePrice, saleStart: start, saleEnd: end };
}

/** The price a customer actually pays today (sale while active, else regular) */
/**
 * Find a catalog item matching a rim SKU and return its effective retail
 * price — used to auto-price bundle rims. Matched by exact SKU (or SKU inside
 * the model name); category is not required since rim items in the catalog
 * are sometimes stored as "Tires" rather than "Wheels / Rims".
 */
export function lookupRimUnitPrice(tires, rimSku) {
  const sku = String(rimSku || '').trim().toUpperCase();
  if (!sku) return null;
  const wheel = (tires || []).find(t => t && (
    String(t.sku || '').trim().toUpperCase() === sku
    || String(t.model || '').toUpperCase().split(/[^A-Z0-9]+/).includes(sku)
  ));
  if (!wheel) return null;
  const price = getEffectiveRetail(wheel);
  return Number.isFinite(parseFloat(price)) && parseFloat(price) > 0 ? parseFloat(price) : null;
}

export function getEffectiveRetail(tire) {
  const sale = getSaleInfo(tire);
  return sale.saleActive ? sale.salePrice : getRegularPrice(tire);
}

// ========== TRAVEL SURCHARGE (by postal code) ==========
// Source: quickrev_postal_codes.md — QuickRev Postal Code Service Area Logic

export const POSTAL_ZONE_LABELS = {
  zone1: 'Halifax',
  zone2: 'Dartmouth',
  zone3: 'Bedford & Sackville',
  suburban: 'Suburban',
  rural: 'Rural',
  unknown: 'Outside service area',
};

// FSA → zone for flat-rate zones (no surcharge)
export const POSTAL_ZONE_MAP = {
  // Zone 1 — Halifax
  B3H: 'zone1', B3J: 'zone1', B3K: 'zone1', B3L: 'zone1', B3M: 'zone1',
  B3N: 'zone1', B3P: 'zone1', B3R: 'zone1', B3S: 'zone1',
  // Zone 2 — Dartmouth core
  B2V: 'zone2', B2X: 'zone2', B2Y: 'zone2', B3A: 'zone2', B3B: 'zone2',
  // Zone 3 — Bedford & Sackville
  B4A: 'zone3', B4C: 'zone3',
};

// Suburban (fixed surcharge)
export const POSTAL_SUBURBAN_INFO = {
  B3G: { area: 'Eastern Passage', surcharge: 15 },
};

// Rural (fixed surcharge)
export const POSTAL_RURAL_INFO = {
  B3E: { area: 'Porters Lake / Eastern Shore corridor', surcharge: 68 },
  B4G: { area: 'Beaverbank / Kinsac', surcharge: 45 },
  B2R: { area: 'Waverley', surcharge: 42 },
  B2S: { area: 'Preston / Lantz', surcharge: 57 },
  B2T: { area: 'Enfield / Fall River', surcharge: 68 },
};

// Multi-area FSAs: user must pick a sub-area (each has its own pricing)
export const POSTAL_SUB_OPTIONS = {
  B2W: [
    { label: 'Woodlawn / Portland Hills / Shearwater', type: 'suburban', fee: 20 },
    { label: 'Westphal / Lake Loon / Cole Harbour', type: 'rural', fee: 33 },
  ],
  B2Z: [
    { label: 'Cole Harbour / Westphal', type: 'rural', fee: 33 },
    { label: 'Cherry Brook / North Preston / East Preston', type: 'rural', fee: 38 },
    { label: 'Lawrencetown / East, West & Upper / Mineville', type: 'rural', fee: 50 },
  ],
  B3V: [
    { label: 'Herring Cove / Harrietsfield / Williamswood / Fergusons Cove', type: 'zone1', fee: 27 },
    { label: 'Halibut Bay / Bear Cove / East Pennant / West Pennant', type: 'rural', fee: 33 },
    { label: 'Portuguese Cove / Duncans Cove', type: 'rural', fee: 39 },
    { label: 'Sambro / Ketch Harbour / Sambro Creek / Sambro Head', type: 'rural', fee: 48 },
  ],
  B3T: [
    { label: 'Beechville / Lakeside (BLT)', type: 'zone1', fee: 0 },
    { label: 'Timberlea / Goodwood', type: 'zone1', fee: 27 },
    { label: 'Brookside / Hatchet Lake', type: 'rural', fee: 34 },
    { label: 'Whites Lake / Shad Bay', type: 'rural', fee: 45 },
    { label: 'Prospect / Terence Bay / Prospect Bay', type: 'rural', fee: 50 },
  ],
  B3Z: [
    { label: 'Hammonds Plains', type: 'rural', fee: 42 },
    { label: 'Tantallon', type: 'rural', fee: 48 },
    { label: 'Upper Tantallon', type: 'rural', fee: 55 },
    { label: 'Head of St Margarets Bay / Peggys Cove', type: 'rural', fee: 68 },
  ],
  B4B: [
    { label: 'Bedford (NW)', type: 'zone3', fee: 0 },
    { label: 'Hammonds Plains', type: 'suburban', fee: 20 },
    { label: 'Upper Hammonds Plains', type: 'rural', fee: 42 },
  ],
  B4E: [
    { label: 'Lower Sackville', type: 'zone3', fee: 0 },
    { label: 'Middle Sackville', type: 'suburban', fee: 20 },
    { label: 'Upper Sackville', type: 'rural', fee: 35 },
  ],
};

/**
 * Resolve an FSA (first 3 chars of a postal code) to a zone + travel surcharge.
 * @param {string} fsa - e.g. "B3K", "B2T", "B2W"
 * @param {number} subIndex - index into POSTAL_SUB_OPTIONS for multi-area FSAs
 * @returns {{zone: string, label: string, surcharge: number, options: Array|null, unknown: boolean}}
 */
export function resolvePostalCode(fsa, subIndex = 0) {
  const code = String(fsa || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  if (!code) {
    return { zone: 'unknown', label: '', surcharge: 0, options: null, unknown: true };
  }
  const options = POSTAL_SUB_OPTIONS[code];
  if (options) {
    const opt = options[Math.min(Math.max(subIndex || 0, 0), options.length - 1)];
    return {
      zone: opt.type,
      label: opt.label,
      surcharge: opt.fee,
      options,
      unknown: false,
    };
  }
  const rural = POSTAL_RURAL_INFO[code];
  if (rural) {
    return { zone: 'rural', label: rural.area, surcharge: rural.surcharge, options: null, unknown: false };
  }
  const suburban = POSTAL_SUBURBAN_INFO[code];
  if (suburban) {
    return { zone: 'suburban', label: suburban.area, surcharge: suburban.surcharge, options: null, unknown: false };
  }
  const zone = POSTAL_ZONE_MAP[code];
  if (zone) {
    return { zone, label: POSTAL_ZONE_LABELS[zone] || zone, surcharge: 0, options: null, unknown: false };
  }
  return { zone: 'unknown', label: POSTAL_ZONE_LABELS.unknown, surcharge: 0, options: null, unknown: true };
}