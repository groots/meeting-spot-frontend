'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import LocationTypeSelector from '@/components/LocationTypeSelector';
import { FOOD_SUBCATEGORIES } from '@/components/CreateRequestForm';

// Params posted to POST /:id/refine. All optional — the backend falls back to
// the stored location type, time-of-day, and default radius/count when omitted.
// `time_of_day` of '' explicitly clears the stored preference (Any).
export interface RefineParams {
  location_type?: string;
  open_now?: boolean;
  radius?: number;
  max_results?: number;
  time_of_day?: 'morning' | 'afternoon' | 'evening' | '';
}

interface RefineControlProps {
  currentLocationType?: string | null;
  currentTimeOfDay?: string | null;
  onRefine: (params: RefineParams) => void | Promise<void>;
  refining?: boolean;
  // Soft premium gate: the server still refines for non-premium owners (distance
  // ranking) but flags the travel-time fairness upsell via X-Premium-Required.
  premiumRequired?: boolean;
  error?: string | null;
}

// A wider search re-runs discovery at 5km and surfaces more options; mirrors the
// "show more / wider radius" affordance from the plan.
const WIDE_RADIUS = 5000;
// The discovery pool ceiling (one Nearby Search page); load-more steps toward it.
const MAX_RESULTS_CAP = 20;
// Default number of results the backend returns when max_results is omitted.
const DEFAULT_RESULTS = 5;
const RESULTS_STEP = 5;

const TIME_OF_DAY_OPTIONS: Array<{ value: '' | 'morning' | 'afternoon' | 'evening'; label: string }> = [
  { value: '', label: 'Any time' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

// Normalize an incoming stored preference to one of the selector values.
const normalizeTimeOfDay = (value?: string | null): '' | 'morning' | 'afternoon' | 'evening' => {
  if (value === 'morning' || value === 'afternoon' || value === 'evening') return value;
  return '';
};

// Parse "Restaurant / Food: Italian" → { category: "Restaurant / Food", subcategory: "Italian" }.
const parseLocationType = (
  value?: string | null
): { category: string; subcategory: string } => {
  if (!value) {
    return { category: 'Restaurant / Food', subcategory: FOOD_SUBCATEGORIES[0] };
  }
  const colonIdx = value.indexOf(':');
  if (colonIdx > 0) {
    const base = value.slice(0, colonIdx).trim();
    const sub = value.slice(colonIdx + 1).trim();
    if (base === 'Restaurant / Food' && FOOD_SUBCATEGORIES.includes(sub)) {
      return { category: base, subcategory: sub };
    }
  }
  return { category: value, subcategory: FOOD_SUBCATEGORIES[0] };
};

export default function RefineControl({
  currentLocationType,
  currentTimeOfDay,
  onRefine,
  refining = false,
  premiumRequired = false,
  error,
}: RefineControlProps) {
  const initial = parseLocationType(currentLocationType);
  const [open, setOpen] = useState(false);
  const [locationType, setLocationType] = useState(initial.category);
  const [subcategory, setSubcategory] = useState(initial.subcategory);
  const [openNow, setOpenNow] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<'' | 'morning' | 'afternoon' | 'evening'>(
    normalizeTimeOfDay(currentTimeOfDay)
  );
  // How many results we've asked for so far. "Load more" grows this (capped) so
  // re-running discovery with the larger count perceptually appends options.
  const [resultCount, setResultCount] = useState(DEFAULT_RESULTS);

  useEffect(() => {
    const parsed = parseLocationType(currentLocationType);
    setLocationType(parsed.category);
    setSubcategory(parsed.subcategory);
  }, [currentLocationType]);

  useEffect(() => {
    setTimeOfDay(normalizeTimeOfDay(currentTimeOfDay));
  }, [currentTimeOfDay]);

  // Shared params for every action (location + cuisine + time-of-day + open-now filter).
  const baseParams = (): RefineParams => {
    const hasCuisine =
      locationType === 'Restaurant / Food' &&
      subcategory !== 'Any Food' &&
      subcategory !== 'Other';
    const effectiveLocationType = hasCuisine ? `${locationType}: ${subcategory}` : locationType;
    const params: RefineParams = { location_type: effectiveLocationType, time_of_day: timeOfDay };
    if (openNow) params.open_now = true;
    return params;
  };

  // Plain refine: apply the current filters at the current result count.
  const handleRefine = () => {
    void onRefine({ ...baseParams(), max_results: resultCount });
  };

  // Load more: bump the count (capped) and re-run in the same area.
  const handleLoadMore = () => {
    const next = Math.min(resultCount + RESULTS_STEP, MAX_RESULTS_CAP);
    setResultCount(next);
    void onRefine({ ...baseParams(), max_results: next });
  };

  // Wider area: widen the radius AND grow the count.
  const handleWiderArea = () => {
    const next = Math.min(resultCount + RESULTS_STEP, MAX_RESULTS_CAP);
    setResultCount(next);
    void onRefine({ ...baseParams(), radius: WIDE_RADIUS, max_results: next });
  };

  const atMax = resultCount >= MAX_RESULTS_CAP;

  return (
    <div className="rounded-lg border border-border bg-surface-muted/40 p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
        aria-expanded={open}
      >
        <span className="font-semibold text-foreground">Refine results</span>
        <span className="text-muted-foreground text-sm">{open ? 'Hide' : 'Adjust search'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground">
            Re-run the search with new options. This updates the suggestions for both of you —
            no new invite is sent.
          </p>

          <LocationTypeSelector selectedType={locationType} onChange={setLocationType} disabled={refining} />

          {locationType === 'Restaurant / Food' && (
            <div className="space-y-1.5">
              <label htmlFor="refine-cuisine" className="block text-sm font-medium text-foreground">
                Specific Food Preference
              </label>
              <select
                id="refine-cuisine"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                disabled={refining}
                className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
              >
                {FOOD_SUBCATEGORIES.map((subcat) => (
                  <option key={subcat} value={subcat}>
                    {subcat}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-medium text-foreground">Time of day</label>
            <p className="text-xs text-muted-foreground">
              Only show places open during this part of the day.
            </p>
            <div className="flex flex-wrap gap-2">
              {TIME_OF_DAY_OPTIONS.map((opt) => (
                <button
                  key={opt.value || 'any'}
                  type="button"
                  onClick={() => setTimeOfDay(opt.value)}
                  disabled={refining}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${
                    timeOfDay === opt.value
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-foreground hover:border-primary/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={openNow}
                onChange={(e) => setOpenNow(e.target.checked)}
                disabled={refining}
                className="h-4 w-4 rounded border-border"
              />
              Only show places open now
            </label>
          </div>

          {premiumRequired && (
            <Alert variant="info" title="Travel-time fairness is a premium feature">
              <p className="mb-2">
                Your results were refined using distance ranking. Upgrade to rank spots by fair
                driving time for both people.
              </p>
              <Link
                href="/subscription?plan=premium"
                className="inline-flex items-center text-sm font-medium text-primary hover:underline"
              >
                Upgrade to Premium &rarr;
              </Link>
            </Alert>
          )}
          {error && <p className="text-error text-sm">{error}</p>}

          <div className="flex flex-wrap gap-3">
            <Button onClick={handleRefine} disabled={refining}>
              {refining ? 'Refining…' : 'Refine results'}
            </Button>
            <Button onClick={handleLoadMore} variant="secondary" disabled={refining || atMax}>
              {atMax ? 'All places loaded' : 'Load more places'}
            </Button>
            <Button onClick={handleWiderArea} variant="secondary" disabled={refining}>
              Search a wider area
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
