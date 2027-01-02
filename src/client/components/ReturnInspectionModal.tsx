import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  EquipmentCondition,
  TypeOfWork,
  type ClosePurchaseOrderInput,
  type PurchaseOrderDTO,
  type ReturnChecklistItem,
} from '../../types';
import {
  addDaysIso,
  formatConditionLabel,
  formatCurrency,
  formatWorkType,
  todayIso,
} from '../utils';

interface ReturnInspectionModalProps {
  order: PurchaseOrderDTO;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ClosePurchaseOrderInput) => Promise<void>;
}

interface ChecklistRow extends ReturnChecklistItem {
  defaultFee: number;
  isCustom?: boolean;
}

const DEFAULT_CHECKLIST: ChecklistRow[] = [
  { id: 'hydraulics', label: 'Hydraulic lines & cylinders', status: 'PASS', fee: 0, defaultFee: 280 },
  { id: 'engine', label: 'Engine oil, coolant & filters', status: 'PASS', fee: 0, defaultFee: 140 },
  { id: 'undercarriage', label: 'Tracks, tyres & undercarriage', status: 'PASS', fee: 0, defaultFee: 320 },
  { id: 'cab', label: 'Cab, glass, mirrors & safety lights', status: 'PASS', fee: 0, defaultFee: 220 },
  { id: 'fuel', label: 'Fuel tank topped up', status: 'PASS', fee: 0, defaultFee: 95 },
  { id: 'cleaning', label: 'Exterior wash & bucket/body cleaning', status: 'PASS', fee: 0, defaultFee: 85 },
  { id: 'attachments', label: 'Attachments, pins & quick-coupler locks', status: 'PASS', fee: 0, defaultFee: 160 },
];

const CONDITION_OPTIONS: { value: EquipmentCondition; label: string; desc: string }[] = [
  {
    value: EquipmentCondition.SERVICEABLE,
    label: 'Serviceable',
    desc: 'Ready to rent again immediately after standard turn-around.',
  },
  {
    value: EquipmentCondition.UNSERVICEABLEREPAIRABLE,
    label: 'Repairable',
    desc: 'Requires corrective service before next dispatch.',
  },
  {
    value: EquipmentCondition.UNSERVICEABLEINCOMPLETE,
    label: 'Incomplete',
    desc: 'Missing attachments, pins, or required safety items.',
  },
  {
    value: EquipmentCondition.UNSERVICEABLECONDEMNED,
    label: 'Condemned',
    desc: 'Retired from active fleet due to severe damage.',
  },
];

const STEP_LABELS = ['Unit & readings', 'Checklist & fees', 'Review & close'] as const;

export function ReturnInspectionModal({
  order,
  submitting,
  onClose,
  onSubmit,
}: ReturnInspectionModalProps) {
  const poCode = `PO-${String(order._id).padStart(4, '0')}`;
  const serialLabel = order.allocatedItems.map((i) => i.serialNumber).join(', ') || 'Unassigned';
  const baseRentalTotal = order.baseRentalTotal || order.total;

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [error, setError] = useState<string | null>(null);

  // Step 1 state
  const [returnedAt, setReturnedAt] = useState(() => todayIso());
  const [inspectorName, setInspectorName] = useState('Toomas Kask');
  const [fuelLevelPct, setFuelLevelPct] = useState(100);
  const [engineHours, setEngineHours] = useState('');
  const [returnCondition, setReturnCondition] = useState<EquipmentCondition>(
    EquipmentCondition.SERVICEABLE
  );

  // Step 2 state
  const [checklist, setChecklist] = useState<ChecklistRow[]>(() =>
    DEFAULT_CHECKLIST.map((item) => ({ ...item }))
  );
  const [customLabel, setCustomLabel] = useState('');
  const [customFee, setCustomFee] = useState('120');

  // Step 3 state
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [createMaintTask, setCreateMaintTask] = useState(false);
  const [maintTaskTouched, setMaintTaskTouched] = useState(false);
  const [maintDescription, setMaintDescription] = useState('');
  const [maintWorkType, setMaintWorkType] = useState<TypeOfWork>(TypeOfWork.CORRECTIVE);
  const [maintStartDate, setMaintStartDate] = useState(() => todayIso());
  const [maintEndDate, setMaintEndDate] = useState(() => addDaysIso(2));
  const [maintCost, setMaintCost] = useState('');

  const flaggedItems = useMemo(
    () => checklist.filter((item) => item.status === 'ISSUE'),
    [checklist]
  );

  const damageFeeTotal = useMemo(
    () => flaggedItems.reduce((sum, item) => sum + (Number.isFinite(item.fee) ? Math.max(0, item.fee) : 0), 0),
    [flaggedItems]
  );

  const finalTotal = baseRentalTotal + damageFeeTotal;

  function setItemStatus(id: string, nextStatus: 'PASS' | 'ISSUE') {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextFee = nextStatus === 'ISSUE' ? (item.fee > 0 ? item.fee : item.defaultFee) : 0;
        return { ...item, status: nextStatus, fee: nextFee };
      })
    );
  }

  function updateItemField(id: string, patch: Partial<ChecklistRow>) {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function handleFuelChange(nextFuel: number) {
    const clamped = Math.min(100, Math.max(0, nextFuel));
    setFuelLevelPct(clamped);
    // Automatically flag/clear fuel surcharge suggestion if tank is below 90%
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== 'fuel') return item;
        if (clamped < 90 && item.status === 'PASS') {
          const suggested = Math.max(25, Math.round(((100 - clamped) / 100) * 140));
          return {
            ...item,
            status: 'ISSUE',
            fee: suggested,
            note: `Returned at ${clamped}% fuel`,
          };
        }
        if (clamped >= 90 && item.status === 'ISSUE' && item.note?.startsWith('Returned at ')) {
          return { ...item, status: 'PASS', fee: 0, note: undefined };
        }
        return item;
      })
    );
  }

  function handleAddCustomItem() {
    const label = customLabel.trim();
    if (!label) return;
    const fee = Math.max(0, Math.round(Number(customFee) || 0));
    setChecklist((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        label,
        status: 'ISSUE',
        fee,
        defaultFee: fee,
        isCustom: true,
      },
    ]);
    setCustomLabel('');
    setCustomFee('120');
  }

  function handleRemoveCustomItem(id: string) {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  }

  function goToStep(nextStep: 0 | 1 | 2) {
    setError(null);
    if (nextStep === 2) {
      // Pre-populate maintenance handoff defaults based on inspection outcome
      const shouldDefaultTask =
        returnCondition !== EquipmentCondition.SERVICEABLE || flaggedItems.length > 0;
      if (!maintTaskTouched) {
        setCreateMaintTask(shouldDefaultTask);
      }
      if (!maintDescription.trim()) {
        const labels = flaggedItems.map((i) => i.label);
        setMaintDescription(
          labels.length > 0
            ? `Post-return service (${poCode}): ${labels.join(', ')}`
            : `Post-return inspection check (${poCode})`
        );
      }
      if (!maintCost.trim()) {
        setMaintCost(String(damageFeeTotal));
      }
      setMaintStartDate(returnedAt);
      if (maintEndDate < returnedAt) {
        setMaintEndDate(returnedAt);
      }
    }
    setStep(nextStep);
  }

  async function handleConfirmClose(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const payload: ClosePurchaseOrderInput = {
        returnedAt,
        returnCondition,
        inspectorName: inspectorName.trim() || undefined,
        fuelLevelPct,
        engineHours: engineHours.trim() ? Number(engineHours) : undefined,
        inspectionNotes: inspectionNotes.trim() || undefined,
        checklist: checklist.map(({ id, label, status, fee, note }) => ({
          id,
          label,
          status,
          fee: status === 'ISSUE' ? Math.max(0, Math.round(fee || 0)) : 0,
          note: note?.trim() || undefined,
        })),
        autoCreateMaintenanceTask: createMaintTask,
        ...(createMaintTask
          ? {
              maintenanceDescription: maintDescription.trim() || undefined,
              maintenanceWorkType: maintWorkType,
              maintenanceStartDate: maintStartDate,
              maintenanceEndDate: maintEndDate >= maintStartDate ? maintEndDate : maintStartDate,
              maintenanceCost: Math.max(0, Math.round(Number(maintCost) || 0)),
            }
          : {}),
      };
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete return check-in.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-checkin-title"
    >
      <form
        onSubmit={(e) => {
          if (step < 2) {
            e.preventDefault();
            goToStep((step + 1) as 0 | 1 | 2);
            return;
          }
          void handleConfirmClose(e);
        }}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 id="return-checkin-title" className="text-lg font-semibold text-slate-900">
                Return check-in · {poCode}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {order.plant.name} · Unit{' '}
                <span className="font-mono font-medium text-slate-700">{serialLabel}</span> ·{' '}
                {order.customer.companyName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close check-in"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3-Step Progress Bar */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {STEP_LABELS.map((label, idx) => {
              const active = step === idx;
              const complete = step > idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => goToStep(idx as 0 | 1 | 2)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : complete
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : complete
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {complete ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {step === 0 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Return date
                  </label>
                  <input
                    required
                    type="date"
                    value={returnedAt}
                    onChange={(e) => setReturnedAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Inspector name
                  </label>
                  <input
                    type="text"
                    value={inspectorName}
                    onChange={(e) => setInspectorName(e.target.value)}
                    placeholder="Yard supervisor name"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Fuel level</label>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {fuelLevelPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={fuelLevelPct}
                    onChange={(e) => handleFuelChange(Number(e.target.value))}
                    className="mt-2 w-full accent-amber-600"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[100, 75, 50, 25, 0].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handleFuelChange(val)}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                          fuelLevelPct === val
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {val}%
                      </button>
                    ))}
                  </div>
                  {fuelLevelPct < 90 && (
                    <p className="mt-2 text-[11px] text-amber-800">
                      Below 90% — a refueling charge has been suggested on Step 2.
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Engine meter hours
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={engineHours}
                    onChange={(e) => setEngineHours(e.target.value)}
                    placeholder="e.g. 1248"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                  <p className="mt-2 text-[11px] text-slate-500">
                    Recorded on the inspection log and customer return receipt.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-600">
                  Post-rental fleet condition
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CONDITION_OPTIONS.map((opt) => {
                    const selected = returnCondition === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setReturnCondition(opt.value)}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm font-medium">{opt.label}</div>
                        <div
                          className={`mt-0.5 text-xs ${
                            selected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <span className="text-slate-600">
                  Toggle each checkpoint to <span className="font-medium text-slate-900">Issue</span>{' '}
                  to assess a repair, cleaning, or fuel charge.
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {flaggedItems.length} flagged · {formatCurrency(damageFeeTotal)} fees
                </span>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {checklist.map((item) => {
                  const isIssue = item.status === 'ISSUE';
                  return (
                    <div key={item.id} className="p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                            <span>{item.label}</span>
                            {item.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomItem(item.id)}
                                aria-label={`Remove ${item.label}`}
                                className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          {!isIssue && (
                            <p className="text-[11px] text-slate-500">
                              Suggested fee if flagged: {formatCurrency(item.defaultFee)}
                            </p>
                          )}
                        </div>

                        <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => setItemStatus(item.id, 'PASS')}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              !isIssue
                                ? 'bg-white text-emerald-700 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => setItemStatus(item.id, 'ISSUE')}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                              isIssue
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Issue
                          </button>
                        </div>
                      </div>

                      {isIssue && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[140px_1fr]">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600">
                              Fee (EUR)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={item.fee}
                              onChange={(e) =>
                                updateItemField(item.id, {
                                  fee: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600">
                              Defect / charge note
                            </label>
                            <input
                              type="text"
                              value={item.note ?? ''}
                              onChange={(e) => updateItemField(item.id, { note: e.target.value })}
                              placeholder="Describe issue found on return..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add custom damage charge */}
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3.5">
                <div className="mb-2 text-xs font-medium text-slate-700">
                  Add custom damage or missing-part charge
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="e.g. Cracked amber beacon lens"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={customFee}
                    onChange={(e) => setCustomFee(e.target.value)}
                    aria-label="Custom fee EUR"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none sm:w-28"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    disabled={!customLabel.trim()}
                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add charge
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {/* Totals & Readings Summary */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                  <div className="font-semibold text-slate-900">Return summary</div>
                  <dl className="mt-2.5 space-y-1.5 text-slate-600">
                    <div className="flex justify-between gap-2">
                      <dt>Return date</dt>
                      <dd className="font-mono text-slate-900">{returnedAt}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Condition</dt>
                      <dd className="font-medium text-slate-900">
                        {formatConditionLabel(returnCondition)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Fuel level</dt>
                      <dd className="font-mono tabular-nums text-slate-900">{fuelLevelPct}%</dd>
                    </div>
                    {engineHours.trim() && (
                      <div className="flex justify-between gap-2">
                        <dt>Engine hours</dt>
                        <dd className="font-mono tabular-nums text-slate-900">{engineHours} hrs</dd>
                      </div>
                    )}
                    {inspectorName.trim() && (
                      <div className="flex justify-between gap-2">
                        <dt>Inspector</dt>
                        <dd className="text-slate-900">{inspectorName.trim()}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                  <div className="font-semibold text-slate-900">Final billing summary</div>
                  <dl className="mt-2.5 space-y-1.5 text-slate-600">
                    <div className="flex justify-between gap-2">
                      <dt>
                        Base rental ({order.rentalDays}d × {formatCurrency(order.dailyRate)})
                      </dt>
                      <dd className="font-mono tabular-nums text-slate-900">
                        {formatCurrency(baseRentalTotal)}
                      </dd>
                    </div>
                    {flaggedItems.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2 text-amber-800">
                        <dt className="truncate">{item.label}</dt>
                        <dd className="shrink-0 font-mono tabular-nums">
                          +{formatCurrency(item.fee)}
                        </dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-2 border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
                      <dt>Updated PO total</dt>
                      <dd className="font-mono tabular-nums">{formatCurrency(finalTotal)}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Final inspection notes
                </label>
                <textarea
                  rows={2}
                  value={inspectionNotes}
                  onChange={(e) => setInspectionNotes(e.target.value)}
                  placeholder="Optional summary visible on customer invoice and closed order alert..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              {/* Integrated Maintenance Task Handoff */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={createMaintTask}
                    onChange={(e) => {
                      setMaintTaskTouched(true);
                      setCreateMaintTask(e.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                      <Wrench className="h-3.5 w-3.5 text-amber-700" />
                      <span>Schedule follow-up maintenance task for unit {serialLabel}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Automatically adds a work order to Fleet Maintenance and blocks the unit on the schedule.
                    </p>
                  </div>
                </label>

                {createMaintTask && (
                  <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Task description
                      </label>
                      <input
                        type="text"
                        required={createMaintTask}
                        value={maintDescription}
                        onChange={(e) => setMaintDescription(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Work type
                        </label>
                        <select
                          value={maintWorkType}
                          onChange={(e) => setMaintWorkType(e.target.value as TypeOfWork)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                        >
                          {Object.values(TypeOfWork).map((type) => (
                            <option key={type} value={type}>
                              {formatWorkType(type)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Estimated cost (EUR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={maintCost}
                          onChange={(e) => setMaintCost(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Start date
                        </label>
                        <input
                          type="date"
                          value={maintStartDate}
                          onChange={(e) => setMaintStartDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          End date
                        </label>
                        <input
                          type="date"
                          min={maintStartDate}
                          value={maintEndDate}
                          onChange={(e) => setMaintEndDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <div className="font-mono text-xs tabular-nums text-slate-600">
            Rental {formatCurrency(baseRentalTotal)}
            {damageFeeTotal > 0 ? ` + Fees ${formatCurrency(damageFeeTotal)}` : ''} ={' '}
            <span className="font-semibold text-slate-900">{formatCurrency(finalTotal)}</span>
          </div>

          <div className="flex items-center gap-2">
            {step === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as 0 | 1 | 2)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {step < 2 ? (
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Closing...' : 'Confirm return & close'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
