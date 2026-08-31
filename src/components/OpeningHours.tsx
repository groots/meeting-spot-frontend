'use client';

import { useState } from 'react';
import type { MeetingSpot } from '@/lib/schemas';

interface OpeningHoursProps {
  hours?: MeetingSpot['opening_hours'];
  // Optional extra classes for the wrapper so each card can align spacing.
  className?: string;
}

/**
 * Expandable weekly opening-hours display for a venue card. Collapsed it shows
 * an open/closed hint (from `open_now`); expanded it lists the weekly schedule
 * (`weekday_text`). Renders nothing when no hours data is available, so callers
 * can drop it into any card unconditionally.
 */
export default function OpeningHours({ hours, className }: OpeningHoursProps) {
  const [expanded, setExpanded] = useState(false);

  const weekdayText = hours?.weekday_text ?? null;
  const openNow = hours?.open_now;

  // Nothing meaningful to show (no key / Details returned nothing).
  if (!weekdayText || weekdayText.length === 0) {
    return null;
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        aria-expanded={expanded}
      >
        {typeof openNow === 'boolean' && (
          <span
            className={`font-medium ${openNow ? 'text-success' : 'text-error'}`}
          >
            {openNow ? 'Open now' : 'Closed now'}
          </span>
        )}
        <span className="underline">
          {expanded ? 'Hide hours' : 'View hours'}
        </span>
      </button>

      {expanded && (
        <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
          {weekdayText.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
