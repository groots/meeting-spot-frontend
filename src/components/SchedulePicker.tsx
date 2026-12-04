'use client';

// Collaborative time picker — the time analog of the place-agreement UI in
// MeetingSpotResults. Rendered once a place is locked (completed + selectedPlace).
//
//   OWNER mode  → the owner picks a time; the invitee is read-only.
//   MUTUAL mode → both propose a time; their proposal is a callout with
//                 "Agree to this time" to lock matching times immediately.
//
// When getAvailability is provided, open slots from Google FreeBusy are shown
// above the manual picker (Phase 1: organizer calendar; intersection later).
//
// Once `meetingTime` is set, the picker shows "Add to Calendar": a Google
// Calendar button (built locally), a Download .ics (server `ics` is the source
// of truth, fetched via getCalendarLinks), and an optional Text/email control.
//
// PRIVACY: only the public venue (name + address) is ever put into a calendar
// event; this component never touches anyone's home address or coordinates.
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { buildGoogleCalendarUrl, downloadIcs } from '@/utils/calendar';
import type { MeetingSpot, CalendarLinks, AvailabilityResponse } from '@/lib/schemas';

interface SchedulePickerProps {
  selectionMode?: string | null;
  // True when the viewer is the organizer (User A). Governs read-only state in
  // OWNER mode and which proposed time is "yours".
  isOwner: boolean;
  selectedPlace: MeetingSpot;
  meetingTime?: string | null; // ISO; non-null = time is locked
  myTimeChoice?: string | null;
  theirTimeChoice?: string | null;
  durationMin?: number | null;
  // Record a proposal (page handles the API call + refetch with correct auth).
  onPropose: (meetingTimeIso: string) => Promise<void>;
  proposing?: boolean;
  // Optional FreeBusy open slots (page supplies auth: Bearer or invite token).
  getAvailability?: () => Promise<AvailabilityResponse>;
  calendarConnectHref?: string;
  // Fetch the server's calendar artifacts (google_url + ics) for the .ics download.
  getCalendarLinks?: () => Promise<CalendarLinks>;
  onSendCalendar?: () => void;
  sendState?: 'idle' | 'sending' | 'sent' | 'unavailable';
}

// Format a Date as the value a <input type="datetime-local"> expects
// (YYYY-MM-DDTHH:MM) in the user's local timezone.
function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

// Two proposals "agree" once truncated to the minute.
function sameMinute(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const fa = Math.floor(new Date(a).getTime() / 60000);
  const fb = Math.floor(new Date(b).getTime() / 60000);
  return !Number.isNaN(fa) && fa === fb;
}

export default function SchedulePicker({
  selectionMode,
  isOwner,
  selectedPlace,
  meetingTime,
  myTimeChoice,
  theirTimeChoice,
  durationMin,
  onPropose,
  proposing = false,
  getAvailability,
  calendarConnectHref = '/profile',
  getCalendarLinks,
  onSendCalendar,
  sendState = 'idle',
}: SchedulePickerProps) {
  const isMutual = selectionMode === 'mutual';
  const readOnly = !isMutual && !isOwner; // OWNER mode → invitee can't propose
  const locked = Boolean(meetingTime);

  const [value, setValue] = useState('');
  const [icsState, setIcsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [availabilityState, setAvailabilityState] = useState<'idle' | 'loading' | 'error'>('idle');

  const minValue = toLocalInputValue(new Date());

  useEffect(() => {
    if (locked || readOnly || !getAvailability) return;
    let cancelled = false;
    (async () => {
      try {
        setAvailabilityState('loading');
        const data = await getAvailability();
        if (!cancelled) {
          setAvailability(data);
          setAvailabilityState('idle');
        }
      } catch {
        if (!cancelled) {
          setAvailability(null);
          setAvailabilityState('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locked, readOnly, getAvailability]);

  const handlePropose = async () => {
    if (!value) return;
    // datetime-local has no timezone; interpret as local and send ISO/UTC.
    const iso = new Date(value).toISOString();
    await onPropose(iso);
  };

  const handleDownloadIcs = async () => {
    if (!getCalendarLinks) return;
    try {
      setIcsState('loading');
      const links = await getCalendarLinks();
      downloadIcs(links.ics, 'meeting.ics');
      setIcsState('idle');
    } catch {
      setIcsState('error');
    }
  };

  // --- Locked: show the "add to calendar" affordances. ---
  if (locked && meetingTime) {
    const start = new Date(meetingTime);
    const minutes = typeof durationMin === 'number' && durationMin > 0 ? durationMin : 60;
    const end = new Date(start.getTime() + minutes * 60 * 1000);
    const googleUrl = buildGoogleCalendarUrl({
      title: `Meeting at ${selectedPlace.name}`,
      location: selectedPlace.address
        ? `${selectedPlace.name}, ${selectedPlace.address}`
        : selectedPlace.name,
      description: 'Scheduled via Find A Meeting Spot.',
      start,
      end,
    });

    return (
      <Alert variant="success" title={`Meeting time: ${formatWhen(meetingTime)}`}>
        <p className="mb-3">
          {isMutual
            ? 'You both agreed on this time. A confirmation with an add-to-calendar link was sent to both of you.'
            : 'Your meeting time is set. A confirmation with an add-to-calendar link was sent to both of you.'}
        </p>
        <p className="mb-3 text-foreground/80">Or add it here:</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-3 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:bg-primary-hover transition-colors"
          >
            Add to Google Calendar
          </a>
          {getCalendarLinks && (
            <button
              onClick={handleDownloadIcs}
              disabled={icsState === 'loading'}
              className="inline-flex items-center px-3 py-2 text-sm bg-surface-muted text-foreground rounded-md hover:bg-border transition-colors disabled:opacity-50"
            >
              {icsState === 'loading' ? 'Preparing…' : 'Download .ics'}
            </button>
          )}
          {onSendCalendar && (
            <button
              onClick={onSendCalendar}
              disabled={sendState === 'sending' || sendState === 'sent'}
              className="inline-flex items-center px-3 py-2 text-sm bg-surface-muted text-foreground rounded-md hover:bg-border transition-colors disabled:opacity-50"
            >
              {sendState === 'sending'
                ? 'Sending…'
                : sendState === 'sent'
                  ? 'Calendar link sent ✓'
                  : 'Send me the calendar link'}
            </button>
          )}
        </div>
        {icsState === 'error' && (
          <p className="text-sm mt-2 text-foreground/80">
            Couldn&apos;t prepare the .ics file. Use the Google Calendar button instead.
          </p>
        )}
        {sendState === 'unavailable' && (
          <p className="text-sm mt-2 text-foreground/80">
            We couldn&apos;t send you the calendar link. Use the buttons above instead.
          </p>
        )}
      </Alert>
    );
  }

  // --- Not yet locked: propose a time. ---
  return (
    <div className="bg-card text-card-foreground rounded-lg shadow-sm border border-border p-6">
      <h3 className="text-lg font-semibold mb-2">Pick a time</h3>

      {readOnly ? (
        theirTimeChoice ? (
          <Alert variant="info" title="The organizer proposed a time" className="mt-2">
            <p className="text-xl font-semibold text-foreground tracking-tight">
              {formatWhen(theirTimeChoice)}
            </p>
          </Alert>
        ) : (
          <p className="text-muted-foreground">The organizer will choose the meeting time.</p>
        )
      ) : (
        <>
          <p className="text-muted-foreground mb-4">
            {isMutual
              ? 'Propose a time. It locks in once you both propose the same one.'
              : 'Choose the meeting time to finalize your plan.'}
          </p>

          {getAvailability && (
            <div className="mb-5">
              {availabilityState === 'loading' && (
                <p className="text-sm text-muted-foreground">Checking open times…</p>
              )}
              {availabilityState === 'error' && (
                <p className="text-sm text-muted-foreground mb-2">
                  Couldn&apos;t load calendar availability. You can still pick a time below.
                </p>
              )}
              {availability && !availability.my_connected && isOwner && (
                <Alert variant="neutral" title="Connect Google Calendar" className="mb-3">
                  <p className="mb-3">
                    Connect your calendar to see open times that work for you (and later, both of
                    you).
                  </p>
                  <a
                    href={calendarConnectHref}
                    className="inline-flex items-center px-3 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:bg-primary-hover transition-colors"
                  >
                    Connect in Profile
                  </a>
                </Alert>
              )}
              {availability && availability.slots.length > 0 && (
                <div className="mb-2">
                  <p className="text-sm font-medium text-foreground mb-2">
                    {availability.partial
                      ? isOwner
                        ? 'Open times on your calendar'
                        : "Open times on the organizer's calendar"
                      : 'Times that work for both of you'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availability.slots.map((slot) => (
                      <Button
                        key={slot.start}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={proposing}
                        onClick={() => onPropose(slot.start)}
                      >
                        {formatWhen(slot.start)}
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Or pick a different time below.
                  </p>
                </div>
              )}
            </div>
          )}

          {isMutual && theirTimeChoice && (
            <Alert
              variant="info"
              title="They proposed a time"
              className="mb-4"
            >
              <p className="text-xl font-semibold text-foreground tracking-tight">
                {formatWhen(theirTimeChoice)}
              </p>
              {!sameMinute(myTimeChoice, theirTimeChoice) && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    onClick={() => onPropose(theirTimeChoice)}
                    disabled={proposing}
                  >
                    {proposing ? 'Locking in…' : 'Agree to this time'}
                  </Button>
                  <p className="text-sm text-foreground/70">
                    This locks the meeting for both of you.
                  </p>
                </div>
              )}
            </Alert>
          )}

          {isMutual && myTimeChoice && (
            <div className="mb-4 rounded-lg border border-primary/25 bg-primary/10 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">
                Your proposed time
              </p>
              <p className="text-base font-semibold text-foreground">
                {formatWhen(myTimeChoice)}
              </p>
            </div>
          )}

          {isMutual &&
            myTimeChoice &&
            theirTimeChoice &&
            !sameMinute(myTimeChoice, theirTimeChoice) && (
              <p className="text-info mb-4">
                You proposed different times — adjust to match and it locks in.
              </p>
            )}
          {isMutual && myTimeChoice && !theirTimeChoice && (
            <p className="text-info mb-4">Waiting for the other person to propose a time…</p>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col">
              <label htmlFor="meeting-time" className="text-sm text-muted-foreground mb-1">
                Date &amp; time
              </label>
              <input
                id="meeting-time"
                type="datetime-local"
                value={value}
                min={minValue}
                onChange={(e) => setValue(e.target.value)}
                className="px-3 py-2 rounded-md border border-border bg-surface text-foreground"
              />
            </div>
            <Button onClick={handlePropose} disabled={!value || proposing}>
              {proposing
                ? 'Saving…'
                : isMutual
                  ? myTimeChoice
                    ? 'Update my time'
                    : 'Propose this time'
                  : 'Set meeting time'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
