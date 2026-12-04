'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/contexts/AuthContext';
import { API_ENDPOINTS, FACEBOOK_LOGIN_ENABLED, GOOGLE_CLIENT_ID } from '@/app/config';

interface SocialAuthButtonsProps {
  mode: 'signin' | 'signup';
  googleScriptReady: boolean;
  redirectTarget: string;
}

export default function SocialAuthButtons({
  mode,
  googleScriptReady,
  redirectTarget,
}: SocialAuthButtonsProps) {
  const socialRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const { completeSocialLogin } = useAuth();

  const handleGoogleCredentialResponse = useCallback(
    async (response: { credential: string }) => {
      try {
        setSocialError(null);
        const serverResponse = await fetch(API_ENDPOINTS.googleCallback, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: response.credential }),
        });

        const data = await serverResponse.json();
        if (serverResponse.ok && data?.access_token && data?.user) {
          completeSocialLogin(data.access_token, data.user, true, redirectTarget);
        } else {
          setSocialError(
            data?.message || data?.error || 'Google authentication failed. Please try again.'
          );
        }
      } catch (err) {
        console.error('Error during Google authentication:', err);
        setSocialError('An error occurred during Google authentication');
      }
    },
    [completeSocialLogin, redirectTarget]
  );

  useEffect(() => {
    if (initializedRef.current) return;
    if (typeof window === 'undefined' || !window.google || !GOOGLE_CLIENT_ID || !socialRef.current) {
      return;
    }
    try {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      window.google.accounts.id.renderButton(socialRef.current, {
        theme: 'outline',
        size: 'large',
        width: '300px',
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
        logo_alignment: 'center',
      });
      initializedRef.current = true;
    } catch (e) {
      console.error('Error initializing Google Sign-In:', e);
      setSocialError('Failed to initialize Google Sign-In');
    }
  }, [googleScriptReady, handleGoogleCredentialResponse, mode]);

  const handleFacebookLogin = () => {
    if (window.FB) {
      window.FB.login(
        (response) => {
          if (response.authResponse) {
            const accessToken = response.authResponse.accessToken;
            fetch(API_ENDPOINTS.facebookCallback, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ access_token: accessToken }),
            })
              .then(async (res) => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data?.access_token || !data?.user) {
                  setSocialError(
                    data?.message ||
                      data?.error ||
                      'Facebook authentication failed. Please try again.'
                  );
                  return;
                }
                completeSocialLogin(data.access_token, data.user, true, redirectTarget);
              })
              .catch((error) => {
                console.error('Error during Facebook authentication:', error);
                setSocialError('Error processing Facebook login');
              });
          }
        },
        { scope: 'email,public_profile' }
      );
    } else {
      setSocialError('Facebook login is currently unavailable');
    }
  };

  return (
    <div className="mt-6">
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="px-2 bg-surface text-muted-foreground">Or continue with</span>
        </div>
      </div>

      {socialError && (
        <div className="mt-4 rounded-lg bg-error/10 p-3">
          <div className="text-sm text-error">{socialError}</div>
        </div>
      )}

      <div
        className={`mt-6 grid gap-3 ${FACEBOOK_LOGIN_ENABLED ? 'grid-cols-2' : 'grid-cols-1 place-items-center'}`}
      >
        <div ref={socialRef} className="w-full flex justify-center" />

        {FACEBOOK_LOGIN_ENABLED && (
          <button
            type="button"
            onClick={handleFacebookLogin}
            className="w-full inline-flex justify-center py-2 px-4 border border-border rounded-lg shadow-sm bg-surface text-sm font-medium text-muted-foreground hover:bg-surface-muted"
          >
            <span className="sr-only">
              {mode === 'signup' ? 'Sign up with Facebook' : 'Sign in with Facebook'}
            </span>
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M20 10c0-5.523-4.477-10-10-10S0 4.477 0 10c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V10h2.54V7.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V10h2.773l-.443 2.89h-2.33v6.988C16.343 19.128 20 14.991 20 10z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
