import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import {
  EquipmentCondition,
  type PlantInventoryEntryDTO,
  type PlantInventoryItemDTO,
} from '../../types';
import {
  downloadCsv,
  formatConditionLabel,
  formatCurrency,
  getConditionTextClass,
} from '../utils';

interface StaffCatalogViewProps {
  entries: PlantInventoryEntryDTO[];
  items: PlantInventoryItemDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function StaffCatalogView({ entries, items, loading, onRefresh }: StaffCatalogViewProps) {
  const [subTab, setSubTab] = useState<'entries' | 'items'>('entries');
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState<'ALL' | EquipmentCondition>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [entryModal, setEntryModal] = useState<{
    mode: 'create' | 'edit';
    id?: number;
    name: string;
    description: string;
    price: string;
  } | null>(null);

  const [itemModal, setItemModal] = useState<{
    mode: 'create' | 'edit';
    id?: number;
    plantEntry_Id: number;
    serialNumber: string;
    equipmentCondition: EquipmentCondition;
  } | null>(null);

  const [saving, setSaving] = useState(false);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        String(e._id).includes(q)
    );
  }, [entries, search]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (conditionFilter !== 'ALL' && item.equipmentCondition !== conditionFilter) return false;
      if (!q) return true;
      return (
        item.serialNumber.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, search, conditionFilter]);

  function handleExportCsv() {
    if (subTab === 'entries') {
      downloadCsv(
        'catalog-models.csv',
        ['ID', 'Name', 'Specification', 'Daily Rate EUR', 'Fleet Units', 'Serviceable Units'],
        filteredEntries.map((e) => [
          e._id,
          e.name,
          e.description,
          e.price,
          e.totalUnits ?? 0,
          e.serviceableUnits ?? 0,
        ])
      );
    } else {
      downloadCsv(
        'fleet-units.csv',
        ['Serial', 'Model', 'Specification', 'Condition', 'Active Reservations'],
        filteredItems.map((i) => [
          i.serialNumber,
          i.name,
          i.description,
          formatConditionLabel(i.equipmentCondition),
          i.activeReservations ?? 0,
        ])
      );
    }
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!entryModal) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        name: entryModal.name,
        description: entryModal.description,
        price: Number(entryModal.price),
      };
      if (entryModal.mode === 'create') {
        await api.createCatalogEntry(payload);
        setFeedback({ type: 'success', text: `Created catalog model "${payload.name}".` });
      } else if (entryModal.id !== undefined) {
        await api.updateCatalogEntry(entryModal.id, payload);
        setFeedback({ type: 'success', text: `Updated catalog model "${payload.name}".` });
      }
      setEntryModal(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save catalog entry.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(entry: PlantInventoryEntryDTO) {
    setFeedback(null);
    try {
      await api.deleteCatalogEntry(entry._id);
      setFeedback({ type: 'success', text: `Deleted "${entry.name}".` });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete catalog entry.',
      });
    }
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemModal) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        plantEntry_Id: itemModal.plantEntry_Id,
        serialNumber: itemModal.serialNumber,
        equipmentCondition: itemModal.equipmentCondition,
      };
      if (itemModal.mode === 'create') {
        await api.createInventoryItem(payload);
        setFeedback({ type: 'success', text: `Added unit ${payload.serialNumber.toUpperCase()} to fleet.` });
      } else if (itemModal.id !== undefined) {
        await api.updateInventoryItem(itemModal.id, payload);
        setFeedback({ type: 'success', text: `Updated unit ${payload.serialNumber.toUpperCase()}.` });
      }
      setItemModal(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save fleet unit.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Catalog &amp; fleet
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage rentable plant models, daily rates, physical serial numbers, and equipment condition.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {subTab === 'entries' ? (
            <button
              type="button"
              onClick={() => setEntryModal({ mode: 'create', name: '', description: '', price: '200' })}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add model
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                setItemModal({
                  mode: 'create',
                  plantEntry_Id: entries[0]?._id ?? 1,
                  serialNumber: '',
                  equipmentCondition: EquipmentCondition.SERVICEABLE,
                })
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add unit
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === 'entries' ? 'Search models...' : 'Search serial or model...'}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </div>

          {subTab === 'items' && (
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value as 'ALL' | EquipmentCondition)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-600 focus:outline-none"
            >
              <option value="ALL">All conditions</option>
              {Object.values(EquipmentCondition).map((cond) => (
                <option key={cond} value={cond}>
                  {formatConditionLabel(cond)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('entries')}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'entries'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Catalog models <span className="font-mono tabular-nums opacity-70">{entries.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('items')}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'items'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fleet units <span className="font-mono tabular-nums opacity-70">{items.length}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === 'entries' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Specification</th>
                  <th className="px-4 py-3 text-right">Daily rate</th>
                  <th className="px-4 py-3 text-right">Fleet units</th>
                  <th className="px-4 py-3 text-right">Serviceable</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-sm text-slate-500">
                      Loading catalog...
                    </td>
                  </tr>
                ) : filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                      No catalog models match your search.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => (
                    <tr key={entry._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                        #{entry._id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{entry.name}</td>
                      <td className="px-4 py-3 text-slate-600">{entry.description}</td>
                      <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-900">
                        {formatCurrency(entry.price)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {entry.totalUnits ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                        {entry.serviceableUnits ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Edit ${entry.name}`}
                            onClick={() =>
                              setEntryModal({
                                mode: 'edit',
                                id: entry._id,
                                name: entry.name,
                                description: entry.description,
                                price: String(entry.price),
                              })
                            }
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${entry.name}`}
                            onClick={() => void handleDeleteEntry(entry)}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Specification</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3 text-right">Reservations</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No fleet units match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                        {item.serialNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 text-slate-600">{item.description}</td>
                      <td className={`px-4 py-3 text-xs font-medium ${getConditionTextClass(item.equipmentCondition)}`}>
                        {formatConditionLabel(item.equipmentCondition)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                        {item.activeReservations ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setItemModal({
                              mode: 'edit',
                              id: item._id,
                              plantEntry_Id: item.plantEntry_Id,
                              serialNumber: item.serialNumber,
                              equipmentCondition: item.equipmentCondition,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Entry Create/Edit Modal */}
      {entryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void saveEntry(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="text-lg font-semibold text-slate-900">
              {entryModal.mode === 'create' ? 'Add catalog model' : 'Edit catalog model'}
            </h3>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Plant name</label>
                <input
                  required
                  type="text"
                  value={entryModal.name}
                  onChange={(e) => setEntryModal({ ...entryModal, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  placeholder="Mini excavator"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
                <input
                  required
                  type="text"
                  value={entryModal.description}
                  onChange={(e) => setEntryModal({ ...entryModal, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  placeholder="2.5 Tonne Compact Excavator"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Daily rate (EUR)</label>
                <input
                  required
                  type="number"
                  min={1}
                  step="1"
                  value={entryModal.price}
                  onChange={(e) => setEntryModal({ ...entryModal, price: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEntryModal(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save model'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fleet Item Create/Edit Modal */}
      {itemModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void saveItem(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="text-lg font-semibold text-slate-900">
              {itemModal.mode === 'create' ? 'Add fleet unit' : 'Edit fleet unit'}
            </h3>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Catalog model</label>
                <select
                  value={itemModal.plantEntry_Id}
                  onChange={(e) =>
                    setItemModal({ ...itemModal, plantEntry_Id: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                >
                  {entries.map((entry) => (
                    <option key={entry._id} value={entry._id}>
                      {entry.name} — {entry.description}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Serial number</label>
                <input
                  required
                  type="text"
                  value={itemModal.serialNumber}
                  onChange={(e) => setItemModal({ ...itemModal, serialNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-amber-600 focus:outline-none"
                  placeholder="E01"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Condition</label>
                <select
                  value={itemModal.equipmentCondition}
                  onChange={(e) =>
                    setItemModal({
                      ...itemModal,
                      equipmentCondition: e.target.value as EquipmentCondition,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                >
                  {Object.values(EquipmentCondition).map((cond) => (
                    <option key={cond} value={cond}>
                      {formatConditionLabel(cond)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setItemModal(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save unit'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
