'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../contexts/AuthContext';

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      console.log('[ProtectedRoute] 🔐 No authenticated user found, redirecting to login');
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const target = pathname ? `${pathname}${search}` : '';
      const loginUrl =
        target && target.startsWith('/') && !target.startsWith('/auth/')
          ? `/auth/login?redirect=${encodeURIComponent(target)}`
          : '/auth/login';
      router.push(loginUrl);
    }
  }, [loading, user, router, pathname]);

  if (loading) {
    // Enhanced loading state with staged loading indicator
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-2 border-primary border-t-transparent mb-4"></div>
        <div className="text-primary font-medium">Loading your profile...</div>
        <div className="text-muted-foreground text-sm mt-2">Please wait while we verify your session</div>
      </div>
    );
  }

  if (!user) {
    // Transitional message while redirecting
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background">
        <div className="text-primary font-medium">Redirecting to login...</div>
      </div>
    );
  }

  return <>{children}</>;
}
