import React, { useState } from 'react';
import { Disc, Search, AlertCircle, RefreshCw, Layers } from 'lucide-react';
import { searchDTWheels } from '../utils/touchetteApi';

export default function DTWheelsPanel() {
  const [diameter, setDiameter] = useState('17');
  const [boltPattern, setBoltPattern] = useState('5x114.3');
  const [width, setWidth] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setHasSearched(true);

    try {
      const wheels = await searchDTWheels({
        diameter: diameter.trim(),
        boltPattern: boltPattern.trim(),
        width: width.trim(),
        manufacturer: manufacturer.trim(),
        requestedQty: 4,
      });
      setResults(wheels);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Wheel Inquiry (Groupe Touchette)</h2>
          <p style={styles.subtitle}>Direct live wheel search with fitment specs, pricing, and ETA</p>
        </div>
      </div>

      {errorMessage && (
        <div style={styles.errorBanner}>
          <AlertCircle size={18} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Query Bar */}
      <form onSubmit={handleSearch} style={styles.searchForm}>
        <div style={styles.fieldGroup}>
          <label style={styles.label}>Diameter (inches)</label>
          <input
            type="text"
            placeholder="e.g. 15, 17, 20"
            style={styles.input}
            value={diameter}
            onChange={(e) => setDiameter(e.target.value)}
          />
        </div>

        <div style={styles.fieldGroup}>
          <label style={styles.label}>Bolt Pattern</label>
          <input
            type="text"
            placeholder="e.g. 5x114.3, 6x139.7"
            style={styles.input}
            value={boltPattern}
            onChange={(e) => setBoltPattern(e.target.value)}
          />
        </div>

        <div style={styles.fieldGroup}>
          <label style={styles.label}>Width (optional)</label>
          <input
            type="text"
            placeholder="e.g. 7.0, 8.5"
            style={styles.input}
            value={width}
            onChange={(e) => setWidth(e.target.value)}
          />
        </div>

        <div style={styles.fieldGroup}>
          <label style={styles.label}>Brand (optional)</label>
          <input
            type="text"
            placeholder="e.g. Envy, Fast"
            style={styles.input}
            value={manufacturer}
            onChange={(e) => setManufacturer(e.target.value)}
          />
        </div>

        <button type="submit" style={styles.btnSearch} disabled={isLoading}>
          <Search size={16} />
          {isLoading ? 'Querying DT...' : 'Search Wheels'}
        </button>
      </form>

      {/* Results View */}
      {isLoading ? (
        <div style={styles.loadingState}>
          <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ marginTop: 12 }}>Contacting Groupe Touchette Wheel API...</p>
        </div>
      ) : results.length > 0 ? (
        <div style={styles.grid}>
          {results.map((wheel, idx) => (
            <div key={wheel.GTpartNumber || idx} style={styles.wheelCard}>
              <div style={styles.cardHeader}>
                <div>
                  <span style={styles.brandBadge}>{wheel.manufacturerName || 'WHEEL'}</span>
                  <h4 style={styles.wheelName}>{wheel.model || wheel.shortDescription}</h4>
                </div>
                <div style={styles.priceTag}>
                  <div style={styles.priceVal}>${wheel.price || '—'}</div>
                  <div style={styles.priceSub}>Cost / ea</div>
                </div>
              </div>

              <div style={styles.specsGrid}>
                <div style={styles.spec}>
                  <span style={styles.specLabel}>Size:</span>
                  <span style={styles.specVal}>{wheel.size}</span>
                </div>
                <div style={styles.spec}>
                  <span style={styles.specLabel}>Bolt Pattern:</span>
                  <span style={styles.specVal}>{wheel.boltPattern}</span>
                </div>
                <div style={styles.spec}>
                  <span style={styles.specLabel}>Finish:</span>
                  <span style={styles.specVal}>{wheel.finish || '—'}</span>
                </div>
                <div style={styles.spec}>
                  <span style={styles.specLabel}>Part #:</span>
                  <span style={styles.specVal}>{wheel.GTpartNumber || wheel.manufacturerCode}</span>
                </div>
              </div>

              {wheel.inventoryDetail && (
                <div style={styles.etaBox}>
                  <b>Delivery / Stock:</b> {wheel.inventoryDetail.etaDescription || `${wheel.inventoryDetail.quantity || 0} in warehouse`}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : hasSearched ? (
        <div style={styles.emptyState}>
          <Disc size={36} style={{ color: '#9ca3af', marginBottom: 12 }} />
          <p style={{ fontWeight: 600, color: '#374151' }}>No wheels matching these criteria.</p>
        </div>
      ) : null}
    </div>
  );
}

const styles = {
  container: {
    maxWidth: 1200,
    margin: '24px auto',
    padding: '0 20px',
  },
  header: {
    marginBottom: 20,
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
  searchForm: {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap',
    background: '#fff',
    padding: 18,
    borderRadius: 12,
    border: '1px solid #e5e7eb',
    alignItems: 'flex-end',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    flex: 1,
    minWidth: 140,
  },
  label: {
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
  },
  input: {
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    fontSize: 14,
    outline: 'none',
  },
  btnSearch: {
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
    height: 38,
  },
  loadingState: {
    textAlign: 'center',
    padding: '50px 0',
    color: '#6b7280',
  },
  emptyState: {
    textAlign: 'center',
    padding: '50px 20px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: 16,
    marginTop: 20,
  },
  wheelCard: {
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  brandBadge: {
    fontSize: 11,
    fontWeight: 700,
    background: '#f3f4f6',
    padding: '2px 8px',
    borderRadius: 4,
    color: '#4b5563',
  },
  wheelName: {
    fontSize: 15,
    fontWeight: 700,
    color: '#111827',
    margin: '6px 0 0 0',
  },
  priceTag: {
    textAlign: 'right',
  },
  priceVal: {
    fontSize: 18,
    fontWeight: 700,
    color: '#059669',
  },
  priceSub: {
    fontSize: 11,
    color: '#6b7280',
  },
  specsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
    background: '#f9fafb',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  spec: {
    fontSize: 12,
  },
  specLabel: {
    color: '#6b7280',
    marginRight: 4,
  },
  specVal: {
    fontWeight: 600,
    color: '#1f2937',
  },
  etaBox: {
    fontSize: 12,
    color: '#2563eb',
    background: '#eff6ff',
    padding: '8px 10px',
    borderRadius: 6,
  },
};
