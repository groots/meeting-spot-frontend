'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { API_ENDPOINTS, API_HEADERS } from '../../config';
import { Button } from '@/components/ui/button';
import { useAuth } from '../../contexts/AuthContext';
import ProtectedRoute from '../../components/ProtectedRoute';

const MAX_POLLS = 24; // ~2 minutes of automatic 5s polling before switching to manual refresh
const INITIAL_POLL_INTERVAL_MS = 5000; // 5 seconds

export default function WaitingPage() {
  const router = useRouter();
  const params = useParams();
  const { user, token } = useAuth();
  const requestId = params?.id as string;
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true); // For initial load and manual checks
  const [isPolling, setIsPolling] = useState(false); // Visual indicator for active polling
  const [rateLimited, setRateLimited] = useState(false);
  const [retryAfter, setRetryAfter] = useState<number>(60);
  const pollTimeoutRef = useRef<NodeJS.Timeout>();
  const pollCountRef = useRef(0); // Track number of polls
  const [pollingStopped, setPollingStopped] = useState(false); // State for manual refresh trigger
  const [isResendingInvitation, setIsResendingInvitation] = useState(false);
  const [resendCooldownMinutes, setResendCooldownMinutes] = useState(0);
  const [lastResendTime, setLastResendTime] = useState<Date | null>(null);

  const checkStatus = useCallback(
    async (resetPolling = false) => {
      if (!requestId || !token) return;

      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = undefined;
      }

      if (resetPolling) {
        pollCountRef.current = 0;
        setPollingStopped(false);
        setError(null);
      }

      try {
        setIsLoading(true);
        const response = await fetch(API_ENDPOINTS.meetingRequestStatus(requestId), {
          headers: {
            ...API_HEADERS,
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.status === 429) {
          setRateLimited(true);
          const waitSec = parseInt(response.headers.get('Retry-After') || '60', 10) || 60;
          setRetryAfter(waitSec);
          setIsPolling(true);
          pollTimeoutRef.current = setTimeout(() => {
            void checkStatus(false);
          }, waitSec * 1000);
          return;
        }

        if (!response.ok) {
          throw new Error('Failed to fetch status');
        }

        setRateLimited(false);
        const data = await response.json();
        const nextStatus: string = (data.status || '').toLowerCase();
        setStatus(nextStatus);

        // 'ready' = suggestions generated (awaiting place selection); 'completed' =
        // a place was agreed. Route to the unified owner workspace (/meeting/[id]).
        if (nextStatus === 'ready' || nextStatus === 'completed') {
          setIsPolling(false);
          router.push(`/meeting/${requestId}`);
          return;
        }

        // Terminal error states: stop polling and let the user recover.
        if (nextStatus === 'failed' || nextStatus === 'expired') {
          setIsPolling(false);
          setPollingStopped(true);
          return;
        }

        // Still waiting (pending_b_address / calculating): schedule the next poll.
        pollCountRef.current += 1;
        if (pollCountRef.current < MAX_POLLS) {
          setIsPolling(true);
          setPollingStopped(false);
          pollTimeoutRef.current = setTimeout(() => {
            void checkStatus(false);
          }, INITIAL_POLL_INTERVAL_MS);
        } else {
          setIsPolling(false);
          setPollingStopped(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
        setIsPolling(false);
        setPollingStopped(true);
      } finally {
        setIsLoading(false);
      }
    },
    [requestId, router, token]
  );

  const resendInvitation = async () => {
    try {
      setIsResendingInvitation(true);
      setError(null);
      
      const response = await fetch(API_ENDPOINTS.meetingRequestResendInvitation(requestId), {
        method: 'POST',
        headers: {
          ...API_HEADERS,
          'Authorization': `Bearer ${token}`,
        },
      });
      
      const data = await response.json();
      
      if (response.status === 429) {
        // Rate limited - set the cooldown timer
        setResendCooldownMinutes(data.cooldown_remaining_minutes || 30);
        setLastResendTime(new Date());
        return;
      }
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to resend invitation');
      }
      
      // Successfully resent invitation
      setLastResendTime(new Date());
      setResendCooldownMinutes(30); // Reset to full cooldown period
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend invitation');
    } finally {
      setIsResendingInvitation(false);
    }
  };

  // Effect for initial fetch once auth token is ready
  useEffect(() => {
    if (requestId && token) {
      void checkStatus(true);
    }

    // Cleanup function to clear timeout on unmount or dependency change
    return () => {
      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
      }
    };
  }, [requestId, token, checkStatus]);
  
  // Effect to update the resend cooldown timer
  useEffect(() => {
    if (!lastResendTime || resendCooldownMinutes <= 0) return;
    
    const intervalId = setInterval(() => {
      const elapsedMinutes = Math.floor((new Date().getTime() - lastResendTime.getTime()) / (60 * 1000));
      const remainingMinutes = Math.max(0, resendCooldownMinutes - elapsedMinutes);
      
      setResendCooldownMinutes(remainingMinutes);
      
      if (remainingMinutes <= 0) {
        clearInterval(intervalId);
      }
    }, 30000); // Update every 30 seconds
    
    return () => clearInterval(intervalId);
  }, [lastResendTime, resendCooldownMinutes]);

  // --- UI Rendering ---
  if (isLoading && status === null) { // Show initial loading state only
    return (
      <div className="min-h-screen bg-background py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-foreground mb-8">
              Loading Request Status...
            </h1>
            <div className="flex justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-2 border-primary border-t-transparent"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-foreground mb-8">
              Error Checking Status
            </h1>
            <div className="max-w-md mx-auto p-6 bg-destructive/10 text-destructive rounded-lg">
              {error}
            </div>
            <Button
              onClick={() => void checkStatus(true)} // Manual trigger
              className="mt-4"
              disabled={isLoading} // Disable button while loading manual check
            >
              {isLoading ? 'Checking...' : 'Try Checking Status Again'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Main Waiting UI
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-foreground mb-8">
              Waiting for Response
            </h1>
            <div className="max-w-md mx-auto">
              <div className="p-6 bg-card rounded-lg shadow-lg">
                <div className="flex flex-col items-center space-y-4">
                  {/* Spinner only if actively polling */}
                  {isPolling && (
                      <div className="animate-spin rounded-full h-12 w-12 border-2 border-primary border-t-transparent"></div>
                  )}
                   {/* Paused icon if polling stopped (and not loading a manual check) */}
                   {pollingStopped && !isLoading && !error && (
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                         <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                       </svg>
                   )}
                   {/* Loading indicator specifically for manual check */}
                   {isLoading && pollingStopped && (
                       <div className="animate-spin rounded-full h-12 w-12 border-2 border-primary border-t-transparent"></div>
                   )}
                  <p className="text-lg text-foreground">
                    {status === 'pending_b_address' && 'Waiting for the other person to submit their address...'}
                    {status === 'calculating' && 'Finding the best meeting spots...'}
                    {status === 'failed' && 'We couldn\u2019t find matching meeting spots for this request.'}
                    {status === 'expired' && 'This meeting request has expired.'}
                    {pollingStopped &&
                      status !== 'completed' &&
                      status !== 'failed' &&
                      status !== 'expired' &&
                      `Still waiting (${status === 'pending_b_address' ? 'Waiting for reply' : status || 'Unknown'})`}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Request ID: {requestId}
                  </p>
                  <Link
                    href={`/meeting/${requestId}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Open meeting details
                  </Link>
                  
                  {/* Resend Invitation Button - only show for pending_b_address status */}
                  {status === 'pending_b_address' && (
                    <div className="mt-4 w-full">
                      <Button
                        onClick={resendInvitation}
                        className="w-full"
                        variant="outline"
                        disabled={isResendingInvitation || resendCooldownMinutes > 0}
                      >
                        {isResendingInvitation ? (
                          <div className="flex items-center justify-center">
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary border-t-transparent mr-2"></div>
                            Resending...
                          </div>
                        ) : resendCooldownMinutes > 0 ? (
                          `Resend Available in ${resendCooldownMinutes} minutes`
                        ) : (
                          'Resend Invitation'
                        )}
                      </Button>
                      {lastResendTime && resendCooldownMinutes === 0 && (
                        <p className="text-xs text-success mt-1">Invitation can be resent now</p>
                      )}
                      {lastResendTime && resendCooldownMinutes > 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Last sent: {lastResendTime.toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  )}
                  
                  {/* Rate Limit Message */}
                  {rateLimited && (
                    <div className="mt-4 p-3 bg-warning/15 text-warning rounded-lg w-full">
                      <p className="text-sm text-center">
                        Checking too frequently. Waiting {retryAfter} seconds before the next automatic check...
                      </p>
                    </div>
                  )}
                  
                  {/* Manual Refresh Section */}
                   {pollingStopped && !error && status !== 'failed' && status !== 'expired' && (
                     <div className="mt-4 p-3 bg-info/15 text-info rounded-lg w-full">
                       <p className="text-sm text-center">
                         Automatic status checks have paused. You can check again anytime.
                       </p>
                       <Button
                         onClick={() => void checkStatus(true)} // Manual trigger
                         className="mt-2 w-full"
                         variant="outline"
                         disabled={isLoading} // Disable while manual check is loading
                       >
                         {isLoading ? 'Checking...' : 'Check Status Now'}
                       </Button>
                     </div>
                   )}

                  {(status === 'failed' || status === 'expired') && (
                    <div className="mt-4 w-full flex flex-col gap-2">
                      <Link
                        href="/create"
                        className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
                      >
                        Create a New Request
                      </Link>
                      <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center rounded-md bg-surface-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-border transition-colors"
                      >
                        Back to Dashboard
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
