import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import {
  TypeOfWork,
  type MaintenancePlanDTO,
  type PlantInventoryItemDTO,
  type YearlyMaintenanceCostDTO,
} from '../../types';
import {
  downloadCsv,
  formatConditionLabel,
  formatCurrency,
  formatWorkType,
  getConditionTextClass,
  todayIso,
} from '../utils';

interface StaffMaintenanceViewProps {
  plans: MaintenancePlanDTO[];
  costs: YearlyMaintenanceCostDTO[];
  items: PlantInventoryItemDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function StaffMaintenanceView({
  plans,
  costs,
  items,
  loading,
  onRefresh,
}: StaffMaintenanceViewProps) {
  const [search, setSearch] = useState('');
  const [workFilter, setWorkFilter] = useState<'ALL' | TypeOfWork>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [plantId, setPlantId] = useState<number>(items[0]?._id ?? 1);
  const [description, setDescription] = useState('');
  const [typeOfWork, setTypeOfWork] = useState<TypeOfWork>(TypeOfWork.PREVENTIVE);
  const [startDate, setStartDate] = useState(() => todayIso());
  const [endDate, setEndDate] = useState(() => todayIso());
  const [price, setPrice] = useState('150');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const maxTotal = Math.max(1, ...costs.map((c) => c.totalCost));

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans
      .map((plan) => {
        const tasks = plan.tasks.filter((t) => {
          if (workFilter !== 'ALL' && t.typeOfWork !== workFilter) return false;
          if (!q) return true;
          return (
            plan.serialNumber.toLowerCase().includes(q) ||
            plan.plantName.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q)
          );
        });
        return { ...plan, tasks };
      })
      .filter((plan) => {
        if (workFilter !== 'ALL' && plan.tasks.length === 0) return false;
        if (!q) return true;
        return (
          plan.serialNumber.toLowerCase().includes(q) ||
          plan.plantName.toLowerCase().includes(q) ||
          plan.tasks.length > 0
        );
      });
  }, [plans, search, workFilter]);

  function handleExportCsv() {
    const rows: (string | number)[][] = [];
    for (const plan of filteredPlans) {
      for (const task of plan.tasks) {
        rows.push([
          plan.yearOfAction,
          plan.serialNumber,
          plan.plantName,
          task.description,
          formatWorkType(task.typeOfWork),
          task.schedule.startDate,
          task.schedule.endDate,
          task.price,
        ]);
      }
    }
    downloadCsv(
      'maintenance-tasks.csv',
      ['Year', 'Serial', 'Model', 'Task Description', 'Work Type', 'Start Date', 'End Date', 'Cost EUR'],
      rows
    );
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await api.createMaintenanceTask({
        plantId,
        description,
        typeOfWork,
        startDate,
        endDate,
        price: Number(price),
      });
      setShowModal(false);
      setDescription('');
      setFeedback({ type: 'success', text: 'Maintenance task scheduled.' });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create task.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTask(taskId: number) {
    setFeedback(null);
    try {
      await api.deleteMaintenanceTask(taskId);
      setFeedback({ type: 'success', text: 'Maintenance task removed.' });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to remove task.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Maintenance plans
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Schedule preventive, corrective, and operative work and monitor annual service spend.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              if (items.length > 0 && !items.some((i) => i._id === plantId)) {
                setPlantId(items[0]._id);
              }
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule task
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

      {/* Yearly Cost Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {costs.map((yearRow) => (
          <div key={yearRow.year} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-xs font-medium text-slate-500">{yearRow.year}</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {formatCurrency(yearRow.totalCost)}
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-sm bg-slate-100">
              <div
                className="h-full bg-amber-600"
                style={{ width: `${Math.round((yearRow.totalCost / maxTotal) * 100)}%` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>Prev {formatCurrency(yearRow.preventiveCost)}</span>
              <span aria-hidden="true">·</span>
              <span>Corr {formatCurrency(yearRow.correctiveCost)}</span>
              <span aria-hidden="true">·</span>
              <span>Op {formatCurrency(yearRow.operativeCost)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search unit serial, model, or task..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['ALL', TypeOfWork.PREVENTIVE, TypeOfWork.CORRECTIVE, TypeOfWork.OPERATIVE] as const).map(
            (type) => (
              <button
                key={type}
                type="button"
                onClick={() => setWorkFilter(type)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  workFilter === type
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {type === 'ALL' ? 'All types' : formatWorkType(type)}
              </button>
            )
          )}
        </div>
      </div>

      {/* Plans List */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No maintenance plans match your search or work type filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPlans.map((plan) => (
            <div key={plan.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-sm font-semibold text-slate-900">
                      {plan.serialNumber}
                    </h2>
                    <span className="text-sm font-medium text-slate-700">{plan.plantName}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {plan.yearOfAction}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {plan.plantDescription} ·{' '}
                    <span className={getConditionTextClass(plan.equipmentCondition)}>
                      {formatConditionLabel(plan.equipmentCondition)}
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatCurrency(plan.tasks.reduce((sum, t) => sum + t.price, 0))}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {plan.tasks.length} {plan.tasks.length === 1 ? 'task' : 'tasks'}
                  </div>
                </div>
              </div>

              {plan.tasks.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-500">No tasks scheduled in this plan.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-medium text-slate-500">
                        <th className="px-5 py-2.5">Description</th>
                        <th className="px-5 py-2.5">Work type</th>
                        <th className="px-5 py-2.5">Schedule</th>
                        <th className="px-5 py-2.5 text-right">Cost</th>
                        <th className="px-5 py-2.5 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {plan.tasks.map((task) => (
                        <tr key={task.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 text-slate-900">{task.description}</td>
                          <td className="px-5 py-3 text-xs font-medium text-slate-600">
                            {formatWorkType(task.typeOfWork)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-xs tabular-nums text-slate-600">
                            {task.schedule.startDate} to {task.schedule.endDate}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-900">
                            {formatCurrency(task.price)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              aria-label={`Remove ${task.description}`}
                              onClick={() => void handleDeleteTask(task.id)}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Schedule Task Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateTask(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="text-lg font-semibold text-slate-900">Schedule maintenance task</h3>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Fleet unit</label>
                <select
                  value={plantId}
                  onChange={(e) => setPlantId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                >
                  {items.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.serialNumber} — {item.name} ({formatConditionLabel(item.equipmentCondition)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Task description</label>
                <input
                  required
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Hydraulic hose inspection"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Work type</label>
                  <select
                    value={typeOfWork}
                    onChange={(e) => setTypeOfWork(e.target.value as TypeOfWork)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  >
                    {Object.values(TypeOfWork).map((type) => (
                      <option key={type} value={type}>
                        {formatWorkType(type)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Estimated cost (EUR)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Start date</label>
                  <input
                    required
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">End date</label>
                  <input
                    required
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Add task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
