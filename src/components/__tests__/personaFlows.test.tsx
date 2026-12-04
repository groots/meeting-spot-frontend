/// <reference types="jest" />
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MeetingSpotResults from '@/components/MeetingSpotResults';
import SchedulePicker from '@/components/SchedulePicker';
import RefineControl from '@/components/RefineControl';
import type { MeetingSpot } from '@/lib/schemas';

const sampleSpot: MeetingSpot = {
  name: 'Midpoint Cafe',
  place_id: 'place_123',
  address: '100 Main St, Boston, MA',
  location: { lat: 42.3601, lng: -71.0589 },
  rating: 4.6,
  user_ratings_total: 210,
  distance: 1.2,
  travel_time_a_sec: 600, // 10 min for User A
  travel_time_b_sec: 1200, // 20 min for User B
};

describe('MeetingSpotResults persona perspective', () => {
  it('maps travel_time_b_sec to You and travel_time_a_sec to Them for User B (invitee)', () => {
    render(
      <MeetingSpotResults
        spots={[sampleSpot]}
        isOwner={false}
        selectionMode="owner"
        completed={false}
      />
    );

    expect(screen.getByText('You: 20 min')).toBeInTheDocument();
    expect(screen.getByText('Them: 10 min')).toBeInTheDocument();
    expect(
      screen.getByText(/Waiting for the organizer to choose the final spot/i)
    ).toBeInTheDocument();
  });

  it('maps travel_time_a_sec to You and travel_time_b_sec to Them for User A (owner)', () => {
    render(
      <MeetingSpotResults
        spots={[sampleSpot]}
        isOwner={true}
        selectionMode="owner"
        completed={false}
      />
    );

    expect(screen.getByText('You: 10 min')).toBeInTheDocument();
    expect(screen.getByText('Them: 20 min')).toBeInTheDocument();
  });

  it('opens distinct place-search and directions URLs for Open in Maps vs Get Directions', () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <MeetingSpotResults
        spots={[sampleSpot]}
        isOwner={false}
        selectionMode="owner"
        completed={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /open in maps/i }));
    fireEvent.click(screen.getByRole('button', { name: /get directions/i }));

    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(openSpy.mock.calls[0][0]).toContain('/maps/search/?api=1');
    expect(openSpy.mock.calls[0][0]).toContain('query_place_id=place_123');
    expect(openSpy.mock.calls[1][0]).toContain('/maps/dir/?api=1');

    openSpy.mockRestore();
  });
});

describe('SchedulePicker persona calendar labels', () => {
  const partialAvailability = async () => ({
    slots: [{ start: '2026-12-10T15:00:00.000Z', end: '2026-12-10T16:00:00.000Z' }],
    partial: true,
    my_connected: false,
    their_connected: true,
    window_start: '2026-12-10T00:00:00.000Z',
    window_end: '2026-12-17T00:00:00.000Z',
  });

  it("shows organizer's calendar label for User B in mutual mode", async () => {
    render(
      <SchedulePicker
        selectionMode="mutual"
        isOwner={false}
        selectedPlace={sampleSpot}
        onPropose={jest.fn()}
        getAvailability={partialAvailability}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Open times on the organizer's calendar")).toBeInTheDocument();
    });
  });

  it('shows your calendar label for User A (owner)', async () => {
    render(
      <SchedulePicker
        selectionMode="mutual"
        isOwner={true}
        selectedPlace={sampleSpot}
        onPropose={jest.fn()}
        getAvailability={partialAvailability}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Open times on your calendar')).toBeInTheDocument();
    });
  });
});

describe('RefineControl cuisine refinement and premium upsell', () => {
  it('parses an existing cuisine subcategory and submits updated cuisine on refine', () => {
    const onRefine = jest.fn();
    render(
      <RefineControl
        currentLocationType="Restaurant / Food: Italian"
        currentTimeOfDay="evening"
        onRefine={onRefine}
        premiumRequired={true}
      />
    );

    // Expand the refine panel
    fireEvent.click(screen.getByRole('button', { name: /refine results/i }));

    const cuisineSelect = screen.getByLabelText(/specific food preference/i) as HTMLSelectElement;
    expect(cuisineSelect.value).toBe('Italian');

    // Change cuisine to Japanese and refine
    fireEvent.change(cuisineSelect, { target: { value: 'Japanese' } });
    fireEvent.click(screen.getByRole('button', { name: /^refine results$/i }));

    expect(onRefine).toHaveBeenCalledWith(
      expect.objectContaining({
        location_type: 'Restaurant / Food: Japanese',
        time_of_day: 'evening',
      })
    );

    // Premium upsell links directly to /subscription?plan=premium
    const upgradeLink = screen.getByRole('link', { name: /upgrade to premium/i });
    expect(upgradeLink).toHaveAttribute('href', '/subscription?plan=premium');
  });
});
