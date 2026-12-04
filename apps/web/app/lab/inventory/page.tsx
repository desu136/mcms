'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Calendar,
  Plus,
  Search,
  Filter,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  X,
  Trash2,
} from 'lucide-react';
import LabStatCard from '../../../components/lab/LabStatCard';

interface ReagentItem {
  id: string;
  catalogId: string;
  name: string;
  category: 'Reagent' | 'Supply' | 'Equipment';
  department: string;
  batchNo: string;
  quantity: number;
  unit: string;
  minStock: number;
  expiryDate: string;
}

const STORAGE_KEY = 'mcms_lab_station_inventory_v1';

export default function LabInventoryPage() {
  const [items, setItems] = useState<ReagentItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Add item form
  const [name, setName] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [category, setCategory] = useState<'Reagent' | 'Supply' | 'Equipment'>('Reagent');
  const [department, setDepartment] = useState('Hematology');
  const [batchNo, setBatchNo] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('kits');
  const [minStock, setMinStock] = useState('5');
  const [expiryDate, setExpiryDate] = useState('');

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setItems(JSON.parse(saved) as ReagentItem[]);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistItems = (next: ReagentItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const getStatus = (item: ReagentItem): 'In Stock' | 'Low Stock' | 'Out of Stock' => {
    if (item.quantity <= 0) return 'Out of Stock';
    if (item.quantity <= item.minStock) return 'Low Stock';
    return 'In Stock';
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedDepartment !== 'All' && item.department !== selectedDepartment) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.catalogId.toLowerCase().includes(q) ||
          item.batchNo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, selectedCategory, selectedDepartment, searchQuery]);

  const stats = useMemo(() => {
    const reagents = items.filter((i) => i.category === 'Reagent').length;
    const supplies = items.filter((i) => i.category === 'Supply').length;
    const equipment = items.filter((i) => i.category === 'Equipment').length;
    const lowStock = items.filter((i) => getStatus(i) !== 'In Stock').length;
    const soonThreshold = Date.now() + 7 * 86400000;
    const expiringSoon = items.filter((i) => {
      if (!i.expiryDate) return false;
      const t = new Date(i.expiryDate).getTime();
      return !Number.isNaN(t) && t <= soonThreshold;
    }).length;
    return { reagents, supplies, equipment, lowStock, expiringSoon };
  }, [items]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newItem: ReagentItem = {
      id: `inv-${Date.now()}`,
      catalogId: catalogId.trim() || `CAT-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      category,
      department,
      batchNo: batchNo.trim() || 'BATCH-01',
      quantity: Math.max(0, parseInt(quantity, 10) || 0),
      unit: unit.trim() || 'units',
      minStock: Math.max(0, parseInt(minStock, 10) || 0),
      expiryDate,
    };
    persistItems([newItem, ...items]);
    setName('');
    setCatalogId('');
    setBatchNo('');
    setIsAddModalOpen(false);
  };

  const handleAdjustStock = (id: string, delta: number) => {
    persistItems(
      items.map((it) =>
        it.id === id ? { ...it, quantity: Math.max(0, it.quantity + delta) } : it,
      ),
    );
  };

  const handleRemoveItem = (id: string) => {
    persistItems(items.filter((it) => it.id !== id));
  };

  return (
    <div className="min-h-screen w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:p-6 flex flex-col gap-4 bg-[#F4F7FB]">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
            <Package className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Laboratory Bench Stock
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Track reagents, vacutainer tubes, and consumables on this workstation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="text-left">
              <div className="text-xs font-bold text-slate-800 leading-none">{todayDisplay}</div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5 leading-none">{dayName}</div>
            </div>
          </div>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/25 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Reagent / Supply</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 xl:gap-3">
        <LabStatCard title="Reagents" value={stats.reagents} color="cyan" change={{ value: stats.reagents, change: 'Local', trend: 'up', label: 'tracked' }} />
        <LabStatCard title="Supplies" value={stats.supplies} color="cyan" change={{ value: stats.supplies, change: 'Local', trend: 'up', label: 'tracked' }} />
        <LabStatCard title="Equipment" value={stats.equipment} color="blue" change={{ value: stats.equipment, change: 'Active', trend: 'up', label: 'units' }} />
        <LabStatCard title="Low / Out Stock" value={stats.lowStock} color="rose" change={{ value: stats.lowStock, change: stats.lowStock > 0 ? 'Reorder' : 'OK', trend: stats.lowStock > 0 ? 'down' : 'up', label: 'items' }} />
        <LabStatCard title="Expiring ≤ 7d" value={stats.expiringSoon} color="purple" change={{ value: stats.expiringSoon, change: 'Check', trend: stats.expiringSoon > 0 ? 'down' : 'up', label: 'batches' }} />
      </div>

      {/* Search & Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 flex flex-col md:flex-row items-center gap-3 bg-slate-50/40">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items by name, catalog ID, or batch..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-white border border-slate-200/80 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/80 rounded-xl"
            >
              <option value="All">All Categories</option>
              <option value="Reagent">Reagent</option>
              <option value="Supply">Supply</option>
              <option value="Equipment">Equipment</option>
            </select>
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/80 rounded-xl"
            >
              <option value="All">All Departments</option>
              <option value="Hematology">Hematology</option>
              <option value="Biochemistry">Biochemistry</option>
              <option value="Microbiology">Microbiology</option>
            </select>
            <button
              onClick={() => {
                setSelectedCategory('All');
                setSelectedDepartment('All');
                setSearchQuery('');
              }}
              className="px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl flex items-center gap-1 cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                <th className="py-3 px-4">Catalog ID</th>
                <th className="py-3 px-3">Item Name</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Batch</th>
                <th className="py-3 px-3">Quantity</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Expiry</th>
                <th className="py-3 px-3 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center text-slate-400">
                    <FlaskConical className="w-7 h-7 mx-auto text-slate-300 mb-2" />
                    <div className="font-semibold text-slate-600">No reagents or supplies logged yet</div>
                    <p className="text-[11px] mt-1">
                      Click &quot;Add Reagent / Supply&quot; to track bench stock locally.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => {
                  const status = getStatus(it);
                  return (
                    <tr key={it.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-blue-600">{it.catalogId}</td>
                      <td className="py-3 px-3 font-bold text-slate-800">{it.name}</td>
                      <td className="py-3 px-3 text-slate-600">{it.category}</td>
                      <td className="py-3 px-3 text-slate-600">{it.department}</td>
                      <td className="py-3 px-3 font-mono text-slate-500">{it.batchNo}</td>
                      <td className="py-3 px-3 font-bold text-slate-800">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            status === 'In Stock'
                              ? 'bg-emerald-50 text-emerald-700'
                              : status === 'Low Stock'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {status === 'In Stock' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500">{it.expiryDate || '—'}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleAdjustStock(it.id, -1)}
                            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 font-bold cursor-pointer"
                          >
                            -1
                          </button>
                          <button
                            onClick={() => handleAdjustStock(it.id, 1)}
                            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 font-bold cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            onClick={() => handleRemoveItem(it.id)}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Item Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleAddItem}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-sm text-slate-900">Add Lab Reagent / Supply</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Item Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. EDTA K2 Blood Tubes (100/pack)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Catalog ID</label>
                <input
                  value={catalogId}
                  onChange={(e) => setCatalogId(e.target.value)}
                  placeholder="e.g. RGT-101"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Batch Number</label>
                <input
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value)}
                  placeholder="e.g. B-2026-09"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="Reagent">Reagent</option>
                  <option value="Supply">Supply</option>
                  <option value="Equipment">Equipment</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Department</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="Hematology">Hematology</option>
                  <option value="Biochemistry">Biochemistry</option>
                  <option value="Microbiology">Microbiology</option>
                  <option value="Immunology">Immunology</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Quantity</label>
                <input
                  type="number"
                  min={0}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Unit</label>
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Min Stock</label>
                <input
                  type="number"
                  min={0}
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
