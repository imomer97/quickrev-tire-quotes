import React, { useState, useEffect } from 'react';
import { Package, Truck, CheckCircle2, AlertCircle, RefreshCw, Send, Search } from 'lucide-react';
import { placeDTOrder, getDTOrderStatus, searchDTTires } from '../utils/touchetteApi';

export default function DTHubPanel({ onSelectTire }) {
  const [subTab, setSubTab] = useState('search'); // 'search' | 'orders' | 'newOrder'
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [orderQuery, setOrderQuery] = useState('');

  // TireInquiry search state
  const [tireSize, setTireSize] = useState('205/55R16');
  const [tireBrand, setTireBrand] = useState('');
  const [tirePartNumber, setTirePartNumber] = useState('');
  const [tireResults, setTireResults] = useState([]);
  const [isSearchingTires, setIsSearchingTires] = useState(false);

  // New Order Form state
  const [poNumber, setPoNumber] = useState(`PO-${Date.now().toString().slice(-6)}`);
  const [isPickup, setIsPickup] = useState(false);
  const [gtPartNumber, setGtPartNumber] = useState('');
  const [quantity, setQuantity] = useState(4);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchOrders = async (orderNum = '') => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const data = await getDTOrderStatus(orderNum);
      setOrders(data);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTireSearch = async (e) => {
    if (e) e.preventDefault();
    if (!tireSize.trim() && !tireBrand.trim() && !tirePartNumber.trim()) {
      setErrorMessage('Enter a tire size (e.g. 205/55R16), brand, or part number.');
      return;
    }
    setIsSearchingTires(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const results = await searchDTTires({
        size: tireSize.trim() || undefined,
        manufacturer: tireBrand.trim() || undefined,
        partNumber: tirePartNumber.trim() || undefined,
      });
      setTireResults(results);
      if (results.length === 0) {
        setErrorMessage('No matching tires returned from DT Tire.');
      }
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsSearchingTires(false);
    }
  };

  useEffect(() => {
    if (subTab === 'orders') {
      fetchOrders();
    }
  }, [subTab]);

  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    if (!gtPartNumber.trim()) {
      setErrorMessage('Please enter a valid Groupe Touchette Part Number (e.g., 767143673.GDYR).');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const result = await placeDTOrder({
        purchaseOrder: poNumber,
        pickup: isPickup,
        items: [{ GTpartNumber: gtPartNumber.trim(), requestedQty: quantity }],
      });

      setSuccessMessage(`Order #${result.orderNumber || 'CONFIRMED'} placed successfully!`);
      setGtPartNumber('');
      setPoNumber(`PO-${Date.now().toString().slice(-6)}`);
      setSubTab('orders');
      fetchOrders();
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={styles.container}>
      {/* Top Header & Sub-Tabs */}
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>DT Tire / Groupe Touchette Hub</h2>
          <p style={styles.subtitle}>Manage direct B2B orders, tracking, and purchase orders</p>
        </div>
        <div style={styles.tabButtons}>
          <button
            style={subTab === 'search' ? styles.tabBtnActive : styles.tabBtn}
            onClick={() => setSubTab('search')}
          >
            <Search size={16} /> Search Tires (TireInquiry)
          </button>
          <button
            style={subTab === 'orders' ? styles.tabBtnActive : styles.tabBtn}
            onClick={() => setSubTab('orders')}
          >
            <Package size={16} /> Recent Orders & Status
          </button>
          <button
            style={subTab === 'newOrder' ? styles.tabBtnActive : styles.tabBtn}
            onClick={() => setSubTab('newOrder')}
          >
            <Send size={16} /> Place Direct Order
          </button>
        </div>
      </div>

      {/* Messages */}
      {errorMessage && (
        <div style={styles.errorBanner}>
          <AlertCircle size={18} />
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div style={styles.successBanner}>
          <CheckCircle2 size={18} />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Live TireInquiry Search View */}
      {subTab === 'search' && (
        <div style={styles.panelCard}>
          <form onSubmit={handleTireSearch} style={{ ...styles.filterRow, flexWrap: 'wrap' }}>
            <div style={{ ...styles.searchBox, flex: '1 1 180px' }}>
              <Search size={16} style={{ color: '#6b7280' }} />
              <input
                type="text"
                placeholder="Tire Size (e.g. 205/55R16)..."
                value={tireSize}
                onChange={(e) => setTireSize(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <div style={{ ...styles.searchBox, flex: '1 1 150px' }}>
              <input
                type="text"
                placeholder="Brand (optional)..."
                value={tireBrand}
                onChange={(e) => setTireBrand(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <div style={{ ...styles.searchBox, flex: '1 1 150px' }}>
              <input
                type="text"
                placeholder="Part # (optional)..."
                value={tirePartNumber}
                onChange={(e) => setTirePartNumber(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <button
              type="submit"
              style={styles.btnSecondary}
              disabled={isSearchingTires}
            >
              <RefreshCw size={15} />
              {isSearchingTires ? 'Searching...' : 'Search DT Tires'}
            </button>
          </form>

          {tireResults.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
              {tireResults.map((item, idx) => {
                const inv = Array.isArray(item.inventoryDetail) ? item.inventoryDetail : (item.inventoryDetail ? [item.inventoryDetail] : []);
                const stock = inv.reduce((sum, w) => sum + (parseInt(w.quantity, 10) || 0) + (parseInt(w.quantityPlus, 10) || 0), 0);
                return (
                  <div key={item.GTpartNumber || idx} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, backgroundColor: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{item.manufacturerName || 'DT Tire'}</div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{item.model || item.shortDescription || item.GTpartNumber}</div>
                          <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#475569' }}>{item.size} · {item.GTpartNumber}</div>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, backgroundColor: stock > 0 ? '#dcfce7' : '#fee2e2', color: stock > 0 ? '#166534' : '#991b1b' }}>
                          {stock > 0 ? `${stock} in stock` : 'Out'}
                        </span>
                      </div>
                      <div style={{ marginTop: 8, fontSize: 13, color: '#0f172a', fontWeight: 600 }}>
                        Wholesale: ${parseFloat(item.price || 0).toFixed(2)} CAD
                        {item.ecoFee ? ` (+$${parseFloat(item.ecoFee).toFixed(2)} eco)` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {onSelectTire && (
                        <button
                          type="button"
                          style={{ ...styles.btnSecondary, flex: 1, justifyContent: 'center', fontSize: 12 }}
                          onClick={() => onSelectTire({
                            id: `dt-${item.GTpartNumber || idx}-${Date.now()}`,
                            brand: item.manufacturerName || 'DT Tire',
                            model: item.model || item.shortDescription || 'Unknown',
                            size: item.size || tireSize,
                            wholesale: parseFloat(item.price) || 0,
                            stock,
                            season: (item.season || '').toLowerCase().includes('win') ? 'Winter' : 'All-Season',
                            distributorId: 'dtTire',
                            partNumber: item.GTpartNumber || item.manufacturerCode,
                            category: 'tire',
                            source: 'api',
                          })}
                        >
                          + Add to Quote
                        </button>
                      )}
                      <button
                        type="button"
                        style={{ ...styles.btnPrimary, flex: 1, justifyContent: 'center', fontSize: 12, padding: '8px 12px' }}
                        onClick={() => {
                          setGtPartNumber(item.GTpartNumber || '');
                          setSubTab('newOrder');
                        }}
                      >
                        Order
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            !isSearchingTires && (
              <div style={styles.emptyState}>
                Enter a tire size (e.g. 205/55R16) and click "Search DT Tires" to query Groupe Touchette's TireInquiry API.
              </div>
            )
          )}
        </div>
      )}

      {/* Orders List View */}
      {subTab === 'orders' && (
        <div style={styles.panelCard}>
          <div style={styles.filterRow}>
            <div style={styles.searchBox}>
              <Search size={16} style={{ color: '#6b7280' }} />
              <input
                type="text"
                placeholder="Search specific Order # (leave empty for last 20)..."
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <button
              style={styles.btnSecondary}
              onClick={() => fetchOrders(orderQuery.trim())}
              disabled={isLoading}
            >
              <RefreshCw size={15} className={isLoading ? 'spin' : ''} />
              {isLoading ? 'Fetching...' : 'Refresh'}
            </button>
          </div>

          {isLoading ? (
            <div style={styles.loadingState}>
              <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite' }} />
              <p>Contacting Groupe Touchette API...</p>
            </div>
          ) : orders.length === 0 ? (
            <div style={styles.emptyState}>
              <Truck size={36} style={{ color: '#9ca3af', marginBottom: 12 }} />
              <p style={{ fontWeight: 600, color: '#374151' }}>No orders found or credentials not configured.</p>
              <p style={{ fontSize: 13, color: '#6b7280' }}>
                Ensure <code>GT_B2B_ID</code>, <code>GT_SECRET_KEY</code>, <code>GT_SOLD_TO_ID</code>, and <code>GT_SOLD_TO_KEY</code> are set in your <code>.env</code>.
              </p>
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.tableHeadRow}>
                    <th style={styles.th}>Order #</th>
                    <th style={styles.th}>PO Reference</th>
                    <th style={styles.th}>Date</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Ship-To / Address</th>
                    <th style={styles.th}>Items</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((ord, idx) => (
                    <tr key={ord.orderNumber || idx} style={styles.tr}>
                      <td style={styles.tdBold}>{ord.orderNumber || '—'}</td>
                      <td style={styles.td}>{ord.poNumber || '—'}</td>
                      <td style={styles.td}>{ord.orderDate ? new Date(ord.orderDate).toLocaleDateString() : '—'}</td>
                      <td style={styles.td}>
                        <span style={styles.statusPill(ord.status)}>{ord.status || 'UNKNOWN'}</span>
                      </td>
                      <td style={styles.td}>
                        {ord.shipToName ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{ord.shipToName}</div>
                            <div style={{ fontSize: 12, color: '#6b7280' }}>
                              {ord.shipToStreetNumber} {ord.shipToStreetName}, {ord.shipToCity} ({ord.shipToProvince})
                            </div>
                          </div>
                        ) : (
                          'Sold-To Primary'
                        )}
                      </td>
                      <td style={styles.td}>
                        {Array.isArray(ord.itemDetail) ? (
                          ord.itemDetail.map((it, i) => (
                            <div key={i} style={{ fontSize: 13 }}>
                              <b>{it.quantity}x</b> {it.item}
                            </div>
                          ))
                        ) : ord.itemDetail ? (
                          <div style={{ fontSize: 13 }}>
                            <b>{ord.itemDetail.quantity}x</b> {ord.itemDetail.item}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Place New Order View */}
      {subTab === 'newOrder' && (
        <div style={styles.panelCard}>
          <h3 style={styles.cardHeader}>Submit Purchase Order to Groupe Touchette</h3>
          <p style={{ fontSize: 14, color: '#4b5563', marginBottom: 20 }}>
            Place a live wholesale PO directly into the DT Tire fulfillment system.
          </p>

          <form onSubmit={handleOrderSubmit} style={styles.orderForm}>
            <div style={styles.formGrid}>
              <div style={styles.formGroup}>
                <label style={styles.label}>PO Reference #</label>
                <input
                  type="text"
                  style={styles.input}
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>GT Part Number (from Tire Search)</label>
                <input
                  type="text"
                  placeholder="e.g. 767143673.GDYR or 05485.MICH"
                  style={styles.input}
                  value={gtPartNumber}
                  onChange={(e) => setGtPartNumber(e.target.value)}
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Quantity</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  style={styles.input}
                  value={quantity}
                  onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Fulfillment Mode</label>
                <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                  <label style={styles.radioLabel}>
                    <input
                      type="radio"
                      checked={!isPickup}
                      onChange={() => setIsPickup(false)}
                    />
                    Standard Delivery / Shipping
                  </label>
                  <label style={styles.radioLabel}>
                    <input
                      type="radio"
                      checked={isPickup}
                      onChange={() => setIsPickup(true)}
                    />
                    In-Person Warehouse Pickup
                  </label>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button
                type="button"
                style={styles.btnSecondary}
                onClick={() => setSubTab('orders')}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={styles.btnPrimary}
                disabled={isSubmitting}
              >
                <Send size={15} />
                {isSubmitting ? 'Submitting to DT Tire...' : 'Confirm & Place PO'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    maxWidth: 1200,
    margin: '24px auto',
    padding: '0 20px',
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    flexWrap: 'wrap',
    gap: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    color: '#111827',
    margin: 0,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    margin: '4px 0 0 0',
  },
  tabButtons: {
    display: 'flex',
    gap: 8,
    background: '#f3f4f6',
    padding: 4,
    borderRadius: 8,
  },
  tabBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    border: 'none',
    background: 'transparent',
    color: '#4b5563',
    fontWeight: 600,
    fontSize: 13,
    borderRadius: 6,
    cursor: 'pointer',
  },
  tabBtnActive: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    border: 'none',
    background: '#fff',
    color: '#e11d48',
    fontWeight: 700,
    fontSize: 13,
    borderRadius: 6,
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    cursor: 'pointer',
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    background: '#fee2e2',
    color: '#b91c1c',
    padding: '12px 16px',
    borderRadius: 8,
    fontSize: 14,
    marginBottom: 16,
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    background: '#dcfce7',
    color: '#15803d',
    padding: '12px 16px',
    borderRadius: 8,
    fontSize: 14,
    marginBottom: 16,
  },
  panelCard: {
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 24,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  },
  cardHeader: {
    fontSize: 18,
    fontWeight: 700,
    margin: '0 0 8px 0',
  },
  filterRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: '#f9fafb',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    padding: '6px 12px',
    flex: 1,
  },
  searchInput: {
    border: 'none',
    background: 'transparent',
    outline: 'none',
    width: '100%',
    fontSize: 14,
  },
  btnPrimary: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: '#e11d48',
    color: '#fff',
    border: 'none',
    padding: '10px 18px',
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 14,
    cursor: 'pointer',
  },
  btnSecondary: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: '#f3f4f6',
    color: '#374151',
    border: '1px solid #d1d5db',
    padding: '8px 14px',
    borderRadius: 8,
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
  },
  tableWrapper: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  tableHeadRow: {
    borderBottom: '2px solid #e5e7eb',
    background: '#f9fafb',
  },
  th: {
    padding: '10px 14px',
    fontSize: 12,
    fontWeight: 600,
    color: '#4b5563',
    textTransform: 'uppercase',
  },
  tr: {
    borderBottom: '1px solid #f3f4f6',
  },
  td: {
    padding: '12px 14px',
    fontSize: 13,
    color: '#374151',
  },
  tdBold: {
    padding: '12px 14px',
    fontSize: 13,
    fontWeight: 700,
    color: '#111827',
  },
  statusPill: (status) => ({
    display: 'inline-block',
    padding: '3px 8px',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 700,
    background: status === 'COMPLETED' ? '#dcfce7' : '#fef3c7',
    color: status === 'COMPLETED' ? '#15803d' : '#b45309',
  }),
  loadingState: {
    textAlign: 'center',
    padding: '40px 0',
    color: '#6b7280',
  },
  emptyState: {
    textAlign: 'center',
    padding: '40px 20px',
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
    gap: 16,
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: 600,
    color: '#374151',
  },
  input: {
    padding: '10px 12px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    fontSize: 14,
    outline: 'none',
  },
  radioLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: '#374151',
    cursor: 'pointer',
  },
};
