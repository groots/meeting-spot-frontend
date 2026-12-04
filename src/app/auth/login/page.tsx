'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import Script from 'next/script';
import SocialAuthButtons from '../../components/SocialAuthButtons';
import {
  API_ENDPOINTS,
  API_HEADERS,
  FACEBOOK_LOGIN_ENABLED,
} from '@/app/config';

// Only allow safe, relative in-app paths for post-login redirects.
function getSafeRedirect(raw: string | null, fallback = '/dashboard'): string {
  if (!raw) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/auth/')) {
    return fallback;
  }
  return raw;
}

// Add a utility function to check server status
const checkServerStatus = async () => {
  try {
    const response = await fetch(`${API_ENDPOINTS.login.split('/auth/login')[0]}/health`, {
      method: 'GET',
      headers: API_HEADERS,
    });
    
    if (response.ok) {
      return { status: 'ok', message: 'Server is running' };
    }
    
    return { 
      status: 'error', 
      message: `Server responded with status: ${response.status}` 
    };
  } catch (err) {
    console.error('Server check error:', err);
    return { 
      status: 'error', 
      message: err instanceof Error ? err.message : 'Cannot connect to server' 
    };
  }
};

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [redirectTarget, setRedirectTarget] = useState('/dashboard');
  const [statusCheck, setStatusCheck] = useState<{ status: string; message: string } | null>(null);
  
  const { login, error, user, token } = useAuth();
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Read URL query params (session_expired + redirect target)
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('session_expired') === 'true') {
      setSessionError('Session expired. Please login again.');
    }
    setRedirectTarget(getSafeRedirect(searchParams.get('redirect'), '/dashboard'));
    if (window.google) {
      setGoogleScriptReady(true);
    }
  }, []);

  // Check if user is already logged in
  useEffect(() => {
    if (user && token) {
      console.log('[Auth] User already logged in, redirecting to', redirectTarget);
      router.replace(redirectTarget);
    }
  }, [user, token, redirectTarget, router]);

  // Check server status if there's an error
  useEffect(() => {
    if (error && error.includes('Server error')) {
      checkServerStatus().then(setStatusCheck);
    }
  }, [error]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      console.log('[Auth] Attempting login with email:', email);
      await login(email, password, rememberMe, redirectTarget);
    } catch (err) {
      console.error('[Auth] Login failed:', err);
      // If the error suggests a server issue, check server status
      if (err instanceof Error && (err.message.includes('Server error') || err.message.includes('Failed to fetch'))) {
        const status = await checkServerStatus();
        setStatusCheck(status);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const registerHref =
    redirectTarget && redirectTarget !== '/dashboard'
      ? `/auth/register?redirect=${encodeURIComponent(redirectTarget)}`
      : '/auth/register';

  return (
    <>
      {/* Load external scripts */}
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setGoogleScriptReady(true)}
      />
      {FACEBOOK_LOGIN_ENABLED && (
        <Script src="https://connect.facebook.net/en_US/sdk.js" strategy="lazyOnload" id="facebook-sdk-script" />
      )}
      
      <div className="min-h-screen flex items-center justify-center bg-background py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full">
          <div className="mb-8 flex flex-col items-center">
            <Link href="/" className="mb-6 flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <MapPin className="h-5 w-5" />
              </span>
              <span className="font-bold text-lg">Find a Meeting Spot</span>
            </Link>
            <h2 className="text-center text-2xl font-bold tracking-tight text-foreground">
              Welcome back
            </h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href={registerHref} className="font-medium text-primary hover:text-primary-hover">
                Create one
              </Link>
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
            <form className="space-y-5" onSubmit={handleLogin}>
              <input type="hidden" name="remember" value={rememberMe ? 'true' : 'false'} />

              {/* Error messages */}
              {(sessionError || error || statusCheck?.status === 'error') && (
                <div className="p-3 bg-error/10 border border-error/20 rounded-lg">
                  <p className="text-sm text-error">
                    {sessionError || error || statusCheck?.message}
                  </p>
                  {statusCheck?.status === 'error' && (
                    <p className="text-xs mt-1 text-error/80">
                      The server appears to be having issues. Please try again later or contact support.
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="email-address" className="text-sm font-medium text-foreground">
                  Email address
                </label>
                <input
                  id="email-address"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="text-sm font-medium text-foreground">
                    Password
                  </label>
                  <Link
                    href="/auth/reset-password"
                    className="text-sm font-medium text-primary hover:text-primary-hover"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="flex items-center">
                <input
                  id="remember-me"
                  name="remember-me"
                  type="checkbox"
                  className="h-4 w-4 rounded border-border text-primary focus:ring-ring"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <label htmlFor="remember-me" className="ml-2 block text-sm text-foreground">
                  Remember me
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="relative w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

            <SocialAuthButtons
              mode="signin"
              googleScriptReady={googleScriptReady}
              redirectTarget={redirectTarget}
            />
          </div>
        </div>
      </div>
    </>
  );
}
