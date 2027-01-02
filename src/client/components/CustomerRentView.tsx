import React, { useEffect, useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import { api } from '../api';
import type { CustomerDetails, PlantInventoryEntryDTO, PurchaseOrderDTO } from '../../types';
import {
  addDaysIso,
  calculateRentalDays,
  formatCurrency,
  getPlantImage,
  todayIso,
} from '../utils';

interface CustomerRentViewProps {
  onOrderCreated: (po: PurchaseOrderDTO) => void;
  initialCustomer?: CustomerDetails | null;
}

export function CustomerRentView({ onOrderCreated, initialCustomer }: CustomerRentViewProps) {
  const [queryName, setQueryName] = useState('');
  const [startDate, setStartDate] = useState(() => addDaysIso(1));
  const [endDate, setEndDate] = useState(() => addDaysIso(4));
  const [plants, setPlants] = useState<PlantInventoryEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingPlant, setBookingPlant] = useState<PlantInventoryEntryDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Customer details for booking modal
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [reference, setReference] = useState('');

  useEffect(() => {
    if (!initialCustomer) return;
    setCompanyName(initialCustomer.companyName ?? '');
    setContactName(initialCustomer.contactName ?? '');
    setEmail(initialCustomer.email ?? '');
    setPhone(initialCustomer.phone ?? '');
    setSiteAddress(initialCustomer.siteAddress ?? '');
    setReference('');
  }, [initialCustomer]);

  const rentalDays = calculateRentalDays(startDate, endDate);

  async function runSearch(name = queryName, start = startDate, end = endDate) {
    if (!start || !end) return;
    if (start > end) {
      setError('Start date cannot be after end date.');
      setPlants([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const results = await api.findAvailablePlants(name, start, end);
      setPlants(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load available equipment.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSearch('', startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingPlant) return;
    setSubmitting(true);
    setError(null);
    try {
      const po = await api.createOrder(bookingPlant._id, startDate, endDate, {
        companyName,
        contactName,
        email,
        phone,
        siteAddress,
        reference,
      });
      setBookingPlant(null);
      onOrderCreated(po);
      await runSearch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit purchase order.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Rent equipment
        </h1>
        <p className="text-sm text-slate-600">
          Check live availability across all plant categories and calculate total cost by rental days.
        </p>
      </div>

      {/* Search & Date Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
        className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12 md:items-end"
      >
        <div className="md:col-span-4">
          <label htmlFor="catalog-search" className="mb-1.5 block text-xs font-medium text-slate-600">
            Equipment name or specification
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="catalog-search"
              type="text"
              placeholder="Excavator, dumper, loader..."
              value={queryName}
              onChange={(e) => setQueryName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="rent-start" className="mb-1.5 block text-xs font-medium text-slate-600">
            Start date
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="rent-start"
              type="date"
              min={todayIso()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="rent-end" className="mb-1.5 block text-xs font-medium text-slate-600">
            End date
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="rent-end"
              type="date"
              min={startDate || todayIso()}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Check stock
          </button>
        </div>
      </form>

      {/* Summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums text-slate-800">{plants.length}</span>
          <span>available models</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-800">
            {rentalDays} {rentalDays === 1 ? 'day' : 'days'}
          </span>
          <span>inclusive rental period</span>
        </div>
        <span className="font-mono tabular-nums">
          {startDate} to {endDate}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="aspect-[4/3] animate-pulse bg-slate-100" />
              <div className="space-y-3 p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-8 w-full animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : plants.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No available equipment found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search term or choosing a different rental date range.
          </p>
          <button
            type="button"
            onClick={() => {
              setQueryName('');
              void runSearch('', startDate, endDate);
            }}
            className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {plants.map((plant) => {
            const estimatedTotal = rentalDays * plant.price;
            return (
              <article
                key={plant._id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  <img
                    src={getPlantImage(plant.name)}
                    alt={plant.description}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="text-base font-semibold text-slate-900">{plant.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{plant.description}</p>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums text-emerald-700">
                      {plant.availableUnits ?? 0} available
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {plant.totalUnits ?? 0} in fleet
                    </span>
                  </div>

                  <div className="mt-auto flex items-end justify-between border-t border-slate-100 pt-4">
                    <div>
                      <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {formatCurrency(estimatedTotal)}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500">
                        {formatCurrency(plant.price)}/day × {rentalDays}d
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={rentalDays === 0}
                      onClick={() => setBookingPlant(plant)}
                      className="whitespace-nowrap rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
                    >
                      Request PO
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Booking Confirmation Modal with Customer Details */}
      {bookingPlant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-po-title"
        >
          <form
            onSubmit={(e) => void handleConfirmBooking(e)}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 id="confirm-po-title" className="text-lg font-semibold text-slate-900">
              Confirm purchase order
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Enter customer and delivery site details. An available unit will be reserved immediately.
            </p>

            <dl className="mt-4 space-y-1.5 border-y border-slate-100 py-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Equipment</dt>
                <dd className="text-right font-medium text-slate-900">
                  {bookingPlant.name} — {bookingPlant.description}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Rental period</dt>
                <dd className="font-mono text-right tabular-nums text-slate-800">
                  {startDate} to {endDate} ({rentalDays}d × {formatCurrency(bookingPlant.price)})
                </dd>
              </div>
              <div className="flex justify-between gap-4 pt-1 font-semibold">
                <dt className="text-slate-900">Estimated total</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(rentalDays * bookingPlant.price)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Company name
                </label>
                <input
                  required
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="NordBuild OÜ"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Site contact person
                </label>
                <input
                  required
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Kalle Tamm"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Delivery site address
                </label>
                <input
                  required
                  type="text"
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  placeholder="Narva mnt 44, Tartu"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ops@company.ee"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Phone / Client PO ref (optional)
                </label>
                <input
                  type="text"
                  value={phone || reference}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setReference(e.target.value);
                  }}
                  placeholder="+372 512 4890"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setBookingPlant(null)}
                disabled={submitting}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit order'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
