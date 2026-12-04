import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Download,
  Trash2,
  X,
  Boxes,
} from 'lucide-react';
import { LabStatCard } from '../../components/lab/LabStatCard';

interface BenchInventoryItem {
  id: string;
  name: string;
  catalogId: string;
  category: 'Reagent' | 'Consumable' | 'Control' | 'PPE';
  department: string;
  batchNo: string;
  quantity: number;
  minStock: number;
  unit: string;
  expiryDate: string;
}

const INVENTORY_KEY = 'mcms_desktop_lab_bench_inventory';

function computeItemStatus(item: BenchInventoryItem): 'In Stock' | 'Low Stock' | 'Expiring Soon' | 'Expired' {
  if (item.expiryDate) {
    const exp = new Date(item.expiryDate).getTime();
    if (!Number.isNaN(exp)) {
      const daysLeft = (exp - Date.now()) / (24 * 60 * 60 * 1000);
      if (daysLeft < 0) return 'Expired';
      if (daysLeft <= 30) return 'Expiring Soon';
    }
  }
  if (item.quantity <= item.minStock) return 'Low Stock';
  return 'In Stock';
}

export function InventoryPage() {
  const [items, setItems] = useState<BenchInventoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(INVENTORY_KEY);
      if (raw) return JSON.parse(raw) as BenchInventoryItem[];
    } catch {
      // ignore
    }
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [category, setCategory] = useState<BenchInventoryItem['category']>('Reagent');
  const [department, setDepartment] = useState('Hematology');
  const [batchNo, setBatchNo] = useState('');
  const [quantity, setQuantity] = useState(10);
  const [minStock, setMinStock] = useState(3);
  const [unit, setUnit] = useState('boxes');
  const [expiryDate, setExpiryDate] = useState('');

  useEffect(() => {
    localStorage.setItem(INVENTORY_KEY, JSON.stringify(items));
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.catalogId.toLowerCase().includes(q) ||
          item.batchNo.toLowerCase().includes(q) ||
          item.department.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedCategory, searchQuery]);

  const metrics = useMemo(() => {
    let low = 0;
    let expiring = 0;
    let ok = 0;
    for (const item of items) {
      const st = computeItemStatus(item);
      if (st === 'Low Stock') low++;
      else if (st === 'Expiring Soon' || st === 'Expired') expiring++;
      else ok++;
    }
    return { total: items.length, ok, low, expiring };
  }, [items]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const entry: BenchInventoryItem = {
      id: `inv-${Date.now()}`,
      name: name.trim(),
      catalogId: catalogId.trim() || `CAT-${Date.now().toString().slice(-4)}`,
      category,
      department: department.trim() || 'General Lab',
      batchNo: batchNo.trim() || 'BATCH-01',
      quantity: Math.max(0, Number(quantity) || 0),
      minStock: Math.max(0, Number(minStock) || 0),
      unit: unit.trim() || 'units',
      expiryDate,
    };
    setItems((prev) => [entry, ...prev]);
    setName('');
    setCatalogId('');
    setBatchNo('');
    setQuantity(10);
    setExpiryDate('');
    setAddModalOpen(false);
  };

  const adjustQuantity = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item)),
    );
  };

  const handleExportCsv = () => {
    const headers = ['Name', 'Catalog ID', 'Category', 'Department', 'Batch #', 'Quantity', 'Unit', 'Expiry', 'Status'];
    const rows = filteredItems.map((i) => [
      i.name,
      i.catalogId,
      i.category,
      i.department,
      i.batchNo,
      i.quantity,
      i.unit,
      i.expiryDate || '—',
      computeItemStatus(i),
    ]);
    const csv =
      [headers, ...rows]
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n') + '\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcms-lab-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="min-h-full w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-5 bg-[#F4F7FB]">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
              <Package className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
                Bench Reagents & Consumables
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Local bench stock tracking, lot expiry monitoring, and CSV export (persisted on this workstation).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleExportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-bold shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Reagent / Supply
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <LabStatCard title="Tracked Items" value={metrics.total} icon={Boxes} color="blue" />
          <LabStatCard title="Optimal Stock" value={metrics.ok} icon={CheckCircle2} color="emerald" />
          <LabStatCard title="Low Stock" value={metrics.low} icon={AlertTriangle} color="amber" />
          <LabStatCard title="Expiring / Expired" value={metrics.expiring} icon={AlertTriangle} color="rose" />
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reagent, catalog ID, lot/batch #..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-700 bg-white focus:outline-none focus:border-blue-500"
            >
              <option value="All">All Categories</option>
              <option value="Reagent">Reagent</option>
              <option value="Consumable">Consumable</option>
              <option value="Control">Control</option>
              <option value="PPE">PPE</option>
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <div className="py-16 px-4 text-center text-xs text-slate-400">
              No laboratory reagents or bench supplies recorded yet. Click &ldquo;Add Reagent / Supply&rdquo; to log stock.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Item / Catalog</th>
                    <th className="py-3 px-4">Category & Dept</th>
                    <th className="py-3 px-4">Batch #</th>
                    <th className="py-3 px-4">Quantity</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const st = computeItemStatus(item);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{item.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{item.catalogId}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-700">{item.category}</div>
                          <div className="text-[10px] text-slate-400">{item.department}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{item.batchNo}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {item.quantity} {item.unit}
                          <div className="text-[10px] text-slate-400 font-normal">Min: {item.minStock}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{item.expiryDate || '—'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              st === 'In Stock'
                                ? 'bg-emerald-50 text-emerald-700'
                                : st === 'Low Stock' || st === 'Expiring Soon'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1">
                          <button
                            onClick={() => adjustQuantity(item.id, -1)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            -1
                          </button>
                          <button
                            onClick={() => adjustQuantity(item.id, 1)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer align-middle"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add Supply Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Add Laboratory Reagent / Supply</h3>
              <button onClick={() => setAddModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddItem} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Reagent / Supply Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g. EDTA K2 Vacutainer Tubes (4mL)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BenchInventoryItem['category'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  >
                    <option value="Reagent">Reagent</option>
                    <option value="Consumable">Consumable</option>
                    <option value="Control">Control</option>
                    <option value="PPE">PPE</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catalog ID</label>
                  <input
                    type="text"
                    value={catalogId}
                    onChange={(e) => setCatalogId(e.target.value)}
                    placeholder="CAT-4012"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Batch / Lot #</label>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    placeholder="LOT-2026-A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={0}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Min Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Add Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default InventoryPage;
