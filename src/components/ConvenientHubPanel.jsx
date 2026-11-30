import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Search, 
  RefreshCw, 
  ShoppingCart, 
  Package, 
  Truck, 
  AlertCircle, 
  CheckCircle, 
  X,
  Disc,
  Info
} from 'lucide-react';
import { 
  checkCatAccount, 
  searchCatTires, 
  searchCatRims, 
  getCatOrders, 
  placeCatOrder, 
  cancelCatOrder 
} from '../utils/catApi';

export default function ConvenientHubPanel({ onSelectTire }) {
  const [activeSubTab, setActiveSubTab] = useState('tires'); // 'tires' | 'rims' | 'orders'
  const [accountInfo, setAccountInfo] = useState(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState('');

  // Tires tab states
  const [tireSize, setTireSize] = useState('225/65R17');
  const [tireBrand, setTireBrand] = useState('');
  const [tireSeason, setTireSeason] = useState('');
  const [tireInStock, setTireInStock] = useState('1');
  const [tireResults, setTireResults] = useState([]);
  const [tiresLoading, setTiresLoading] = useState(false);
  const [tiresError, setTiresError] = useState('');

  // Rims tab states
  const [rimDiameter, setRimDiameter] = useState('');
  const [rimBolt, setRimBolt] = useState('');
  const [rimQuery, setRimQuery] = useState('');
  const [rimResults, setRimResults] = useState([]);
  const [rimsLoading, setRimsLoading] = useState(false);
  const [rimsError, setRimsError] = useState('');

  // Orders tab states
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [orderModalItem, setOrderModalItem] = useState(null); // Item to order
  const [orderQty, setOrderQty] = useState(4);
  const [poNumber, setPoNumber] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('deliver');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(null);

  // Check account on mount
  useEffect(() => {
    loadAccount();
  }, []);

  const loadAccount = async () => {
    setAccountLoading(true);
    setAccountError('');
    try {
      const data = await checkCatAccount();
      if (data.error) {
        setAccountError(data.error.message || 'Failed to authenticate with Convenient Auto');
      } else {
        setAccountInfo(data);
      }
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setAccountLoading(false);
    }
  };

  const handleSearchTires = async (e) => {
    if (e) e.preventDefault();
    if (!tireSize.trim()) {
      setTiresError('Please enter a tire size (e.g. 225/65R17)');
      return;
    }
    setTiresLoading(true);
    setTiresError('');
    try {
      const data = await searchCatTires({
        size: tireSize.trim(),
        season: tireSeason || undefined,
        brand: tireBrand.trim() || undefined,
        in_stock: tireInStock,
      });
      if (data.error) {
        setTiresError(data.error.message);
      } else {
        setTireResults(data.results || []);
      }
    } catch (err) {
      setTiresError(err.message);
    } finally {
      setTiresLoading(false);
    }
  };

  const handleSearchRims = async (e) => {
    if (e) e.preventDefault();
    setRimsLoading(true);
    setRimsError('');
    try {
      const data = await searchCatRims({
        diameter: rimDiameter || undefined,
        bolt: rimBolt || undefined,
        q: rimQuery || undefined,
      });
      if (data.error) {
        setRimsError(data.error.message);
      } else {
        setRimResults(data.results || []);
      }
    } catch (err) {
      setRimsError(err.message);
    } finally {
      setRimsLoading(false);
    }
  };

  const loadOrders = async () => {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const data = await getCatOrders();
      if (data.error) {
        setOrdersError(data.error.message);
      } else {
        setOrders(data.orders || data.results || []);
      }
    } catch (err) {
      setOrdersError(err.message);
    } finally {
      setOrdersLoading(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!orderModalItem) return;
    setSubmittingOrder(true);
    try {
      const orderPayload = {
        items: [
          {
            part_id: orderModalItem.part_id,
            quantity: Number(orderQty) || 4,
            size: orderModalItem.size || undefined,
          }
        ],
        po_number: poNumber.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        delivery: {
          mode: deliveryMode,
        }
      };
      const res = await placeCatOrder(orderPayload);
      if (res.error) {
        alert(`Order error: ${res.error.message}`);
      } else {
        setOrderSuccess(res.order);
        setOrderModalItem(null);
        if (activeSubTab === 'orders') loadOrders();
      }
    } catch (err) {
      alert(`Order submission failed: ${err.message}`);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderNumber) => {
    if (!window.confirm(`Are you sure you want to cancel order ${orderNumber}?`)) return;
    try {
      const res = await cancelCatOrder(orderNumber);
      if (res.error) {
        alert(`Cannot cancel: ${res.error.message}`);
      } else {
        alert(`Order ${orderNumber} cancelled successfully.`);
        loadOrders();
      }
    } catch (err) {
      alert(`Cancel request failed: ${err.message}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 shadow-md border border-slate-700 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Building2 className="w-7 h-7 text-emerald-400" />
            <h1 className="text-2xl font-bold tracking-tight">Convenient Auto & Tire Wholesale</h1>
          </div>
          <p className="text-sm text-slate-300 mt-1">
            Direct Cloudflare Workers API v1 · Live Tire Guru order placement & stock lookup
          </p>
        </div>

        <div className="flex items-center gap-3">
          {accountLoading ? (
            <div className="flex items-center gap-2 text-xs bg-slate-800 px-3 py-1.5 rounded-full border border-slate-700">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />
              <span>Verifying API...</span>
            </div>
          ) : accountInfo ? (
            <div className="flex items-center gap-2 text-xs bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 px-3.5 py-1.5 rounded-full font-medium shadow-sm">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Connected: {accountInfo.client?.name || accountInfo.name || 'Wholesale Client'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs bg-amber-950/80 text-amber-300 border border-amber-700/60 px-3.5 py-1.5 rounded-full font-medium shadow-sm">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Awaiting API Key (CAT_API_KEY)</span>
            </div>
          )}
          <button 
            onClick={loadAccount} 
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition"
            title="Refresh Account Status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {accountError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="font-semibold">Convenient Auto Wholesale API Key Needed</p>
            <p className="text-xs text-amber-700">
              {accountError}. When you receive your <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">CAT_API_KEY</code> from Convenient Auto & Tire, add it to Render's environment variables or local <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">.env</code>.
            </p>
          </div>
        </div>
      )}

      {orderSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-sm">
              <p className="font-bold">Order Placed Successfully!</p>
              <p className="text-xs text-emerald-700">
                Order #{orderSuccess.order_number} · Total: ${orderSuccess.totals?.total?.toFixed(2) || '0.00'} CAD · Sent to Tire Guru
              </p>
            </div>
          </div>
          <button 
            onClick={() => setOrderSuccess(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-2 ${
            activeSubTab === 'tires' 
              ? 'bg-slate-900 text-white shadow-sm' 
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          onClick={() => setActiveSubTab('tires')}
        >
          <Package className="w-4 h-4" />
          <span>Tire Catalog & Stock</span>
        </button>

        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-2 ${
            activeSubTab === 'rims' 
              ? 'bg-slate-900 text-white shadow-sm' 
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          onClick={() => setActiveSubTab('rims')}
        >
          <Disc className="w-4 h-4" />
          <span>JAL Wheels / Rims</span>
        </button>

        <button
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-2 ${
            activeSubTab === 'orders' 
              ? 'bg-slate-900 text-white shadow-sm' 
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          onClick={() => {
            setActiveSubTab('orders');
            loadOrders();
          }}
        >
          <Truck className="w-4 h-4" />
          <span>Orders History</span>
        </button>
      </div>

      {/* SUB-TAB 1: TIRES SEARCH */}
      {activeSubTab === 'tires' && (
        <div className="space-y-4">
          <form onSubmit={handleSearchTires} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Tire Size *</label>
              <input 
                type="text" 
                className="input w-40 font-mono" 
                placeholder="225/65R17" 
                value={tireSize}
                onChange={(e) => setTireSize(e.target.value)}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Brand</label>
              <input 
                type="text" 
                className="input w-36" 
                placeholder="e.g. BOTO, Lanvigator" 
                value={tireBrand}
                onChange={(e) => setTireBrand(e.target.value)}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Season</label>
              <select 
                className="input select w-36" 
                value={tireSeason}
                onChange={(e) => setTireSeason(e.target.value)}
              >
                <option value="">All Seasons</option>
                <option value="all-season">All-Season</option>
                <option value="winter">Winter</option>
                <option value="all-weather">All-Weather</option>
                <option value="summer">Summer</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Availability</label>
              <select 
                className="input select w-36" 
                value={tireInStock}
                onChange={(e) => setTireInStock(e.target.value)}
              >
                <option value="1">In Stock Only</option>
                <option value="0">All Items</option>
              </select>
            </div>

            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={tiresLoading}
            >
              {tiresLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Search Tires</span>
            </button>
          </form>

          {tiresError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{tiresError}</span>
            </div>
          )}

          {/* Results Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tireResults.map((t) => {
              const stock = t.stock || {};
              const stockCount = stock.count ?? (stock.in_stock ? 4 : 0);
              const isLow = stock.low;
              const isPlus = stock.plus;

              return (
                <div key={t.part_id || t.part_number} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between hover:border-slate-300 transition">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">{t.brand || 'Convenient Auto'}</span>
                        <h3 className="font-bold text-slate-900 text-base leading-snug">{t.description || t.model || t.part_number}</h3>
                        <p className="text-sm font-mono text-slate-600 mt-0.5">{t.size}</p>
                      </div>
                      <span className={`badge badge-pill ${stockCount > 0 ? (isLow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800') : 'bg-red-100 text-red-800'}`}>
                        {stockCount > 0 ? (isPlus ? '100+ in stock' : `${stockCount} in stock`) : 'Out of stock'}
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-lg p-2.5 my-3 space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Wholesale (no markup):</span>
                        <span className="font-mono font-semibold">${t.price?.toFixed(2)} CAD</span>
                      </div>
                      {t.env_fee > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Env Fee:</span>
                          <span className="font-mono">+${t.env_fee?.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200">
                        <span>Pre-Tax Cost:</span>
                        <span className="font-mono text-emerald-700">${t.price_with_fee?.toFixed(2) || t.price?.toFixed(2)} CAD</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    {onSelectTire && (
                      <button 
                        className="btn btn-sm btn-outline flex-1 text-xs"
                        onClick={() => {
                          onSelectTire({
                            id: `cat-${t.part_id || t.part_number}-${Date.now()}`,
                            brand: t.brand || 'BOTO',
                            model: t.description || t.model || 'Unknown',
                            size: t.size || tireSize,
                            wholesale: parseFloat(t.price) || 0,
                            stock: stockCount,
                            season: t.season === 'winter' ? 'Winter' : 'All-Season',
                            distributorId: 'convenient',
                            tier: 'affordable',
                            partNumber: t.part_number || t.part_id,
                            category: 'tire',
                            source: 'api',
                          });
                        }}
                      >
                        + Add to Quote
                      </button>
                    )}

                    <button 
                      className="btn btn-sm btn-primary flex-1 text-xs flex items-center justify-center gap-1"
                      onClick={() => {
                        setOrderModalItem(t);
                        setOrderQty(4);
                      }}
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Order</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!tiresLoading && tireResults.length === 0 && (
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
              Enter a tire size above and click "Search Tires" to query Convenient Auto's wholesale catalog.
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: JAL RIMS */}
      {activeSubTab === 'rims' && (
        <div className="space-y-4">
          <form onSubmit={handleSearchRims} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Diameter</label>
              <input 
                type="text" 
                className="input w-28 font-mono" 
                placeholder="17" 
                value={rimDiameter}
                onChange={(e) => setRimDiameter(e.target.value)}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Bolt Pattern</label>
              <input 
                type="text" 
                className="input w-36 font-mono" 
                placeholder="5x114.3" 
                value={rimBolt}
                onChange={(e) => setRimBolt(e.target.value)}
              />
            </div>

            <div className="flex-1 min-w-48">
              <label className="text-xs font-semibold text-slate-500 uppercase block mb-1">Keyword / Part #</label>
              <input 
                type="text" 
                className="input w-full" 
                placeholder="JAL alloy, steel rim..." 
                value={rimQuery}
                onChange={(e) => setRimQuery(e.target.value)}
              />
            </div>

            <button 
              type="submit" 
              className="btn btn-primary"
              disabled={rimsLoading}
            >
              {rimsLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Search Rims</span>
            </button>
          </form>

          {rimsError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{rimsError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rimResults.map((r) => {
              const stock = r.stock || {};
              const stockCount = stock.count ?? (stock.in_stock ? 4 : 0);

              return (
                <div key={r.part_id || r.part_number} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between hover:border-slate-300 transition">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">{r.brand || 'JAL Wheels'}</span>
                        <h3 className="font-bold text-slate-900 text-base leading-snug">{r.description || r.part_number}</h3>
                        <p className="text-sm font-mono text-slate-600 mt-0.5">{r.size || r.part_number}</p>
                      </div>
                      <span className={`badge badge-pill ${stockCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {stockCount > 0 ? `${stockCount} in stock` : 'Out of stock'}
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-lg p-2.5 my-3 space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Wholesale (no env fee):</span>
                        <span className="font-mono font-semibold">${r.price?.toFixed(2)} CAD</span>
                      </div>
                      <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200">
                        <span>Pre-Tax Cost:</span>
                        <span className="font-mono text-emerald-700">${r.price?.toFixed(2)} CAD</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    {onSelectTire && (
                      <button 
                        className="btn btn-sm btn-outline flex-1 text-xs"
                        onClick={() => {
                          onSelectTire({
                            id: `cat-rim-${r.part_id || r.part_number}-${Date.now()}`,
                            brand: r.brand || 'JAL',
                            model: r.description || r.part_number || 'Wheel',
                            size: r.size || 'Wheel',
                            wholesale: parseFloat(r.price) || 0,
                            stock: stockCount,
                            distributorId: 'convenient',
                            category: 'wheel',
                            partNumber: r.part_number || r.part_id,
                            source: 'api',
                          });
                        }}
                      >
                        + Add to Quote
                      </button>
                    )}

                    <button 
                      className="btn btn-sm btn-primary flex-1 text-xs flex items-center justify-center gap-1"
                      onClick={() => {
                        setOrderModalItem(r);
                        setOrderQty(4);
                      }}
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Order</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!rimsLoading && rimResults.length === 0 && (
            <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
              Search JAL Wheels & Rims by diameter, bolt pattern, or keyword.
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: ORDERS HISTORY */}
      {activeSubTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-lg">Your Wholesale Orders</h3>
            <button 
              className="btn btn-sm btn-outline flex items-center gap-1.5"
              onClick={loadOrders}
              disabled={ordersLoading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Orders</span>
            </button>
          </div>

          {ordersError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{ordersError}</span>
            </div>
          )}

          {orders.length > 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Order #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">PO #</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Tire Guru</th>
                      <th className="py-3 px-4">Total</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((ord) => (
                      <tr key={ord.order_number} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{ord.order_number}</td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {ord.created_at ? new Date(ord.created_at).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{ord.po_number || '—'}</td>
                        <td className="py-3 px-4">
                          <span className={`badge badge-pill text-xs font-semibold uppercase ${
                            ord.status === 'delivered' || ord.status === 'done' 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : ord.status === 'cancelled' 
                              ? 'bg-red-100 text-red-800' 
                              : 'bg-blue-100 text-blue-800'
                          }`}>
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                          {ord.tireguru?.order_number || ord.tireguru?.state || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          ${ord.totals?.total?.toFixed(2) || '0.00'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {ord.can_cancel && (
                            <button
                              className="btn btn-xs btn-outline text-red-600 hover:bg-red-50 border-red-200"
                              onClick={() => handleCancelOrder(ord.order_number)}
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            !ordersLoading && (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                No orders placed yet. Orders placed through this panel will appear here.
              </div>
            )
          )}
        </div>
      )}

      {/* ORDER SUBMISSION MODAL */}
      {orderModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">Direct Wholesale Order</span>
                <h3 className="font-bold text-lg text-slate-900 mt-0.5">Submit to Tire Guru</h3>
              </div>
              <button 
                onClick={() => setOrderModalItem(null)} 
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 text-sm space-y-1">
              <p className="font-bold text-slate-900">{orderModalItem.brand} - {orderModalItem.description || orderModalItem.part_number}</p>
              <p className="text-xs text-slate-600 font-mono">Size: {orderModalItem.size || 'N/A'}</p>
              <p className="text-xs text-emerald-700 font-semibold">Unit: ${orderModalItem.price?.toFixed(2)} CAD</p>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">Quantity</label>
                <input 
                  type="number" 
                  min="1" 
                  max="50" 
                  className="input w-full font-mono" 
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">PO Number (optional)</label>
                <input 
                  type="text" 
                  className="input w-full" 
                  placeholder="e.g. PO-10057"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">Delivery Mode</label>
                <select 
                  className="input select w-full"
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value)}
                >
                  <option value="deliver">Delivery (Address on file)</option>
                  <option value="pickup">Customer Pickup</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">Notes (optional)</label>
                <textarea 
                  className="input w-full text-xs" 
                  rows={2} 
                  placeholder="Customer name, instructions..."
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                />
              </div>

              <div className="bg-amber-50 text-amber-800 text-xs p-3 rounded-lg border border-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Notice: This sends a real wholesale purchase order directly into Convenient Auto's Tire Guru system.</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button 
                  type="button" 
                  className="btn btn-outline text-xs"
                  onClick={() => setOrderModalItem(null)}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary text-xs"
                  disabled={submittingOrder}
                >
                  {submittingOrder ? 'Submitting Order...' : 'Confirm Real Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
