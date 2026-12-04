'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ProtectedRoute from '../../components/ProtectedRoute';

// Legacy results route — consolidated into the unified live /meeting/[id] workspace.
export default function ResultsRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const requestId = params?.id as string;

  useEffect(() => {
    if (requestId) {
      router.replace(`/meeting/${requestId}`);
    }
  }, [requestId, router]);

  return (
    <ProtectedRoute>
      <div className="min-h-screen flex flex-col items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary border-t-transparent mb-4" />
        <p className="text-muted-foreground text-sm">Opening your meeting workspace…</p>
      </div>
    </ProtectedRoute>
  );
}
