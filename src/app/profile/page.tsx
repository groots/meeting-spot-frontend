'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../contexts/AuthContext';
import ProtectedRoute from '../components/ProtectedRoute';
import { API_ENDPOINTS, API_HEADERS } from '@/app/config';

export default function ProfilePage() {
  const { user, logout, token, refreshUserProfile } = useAuth();
  const router = useRouter();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isConnectingCalendar, setIsConnectingCalendar] = useState(false);
  const [isDisconnectingCalendar, setIsDisconnectingCalendar] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  
  // Form states for editing profile
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  
  // Form states for changing password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Initialize form values when user data is available
  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || '');
      setLastName(user.last_name || '');
    }
  }, [user]);

  // Surface Google Calendar OAuth redirect result (?calendar=connected|error|denied)
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('calendar');
    if (!status) return;
    if (status === 'connected') {
      setCalendarMessage('Google Calendar connected. Open times can now be suggested for meetings.');
      setCalendarError(null);
      void refreshUserProfile();
    } else if (status === 'denied') {
      setCalendarError('Google Calendar access was denied.');
    } else {
      setCalendarError('Could not connect Google Calendar. Try again.');
    }
    router.replace('/profile', { scroll: false });
  }, [refreshUserProfile, router]);

  const handleConnectCalendar = async () => {
    if (!token) return;
    setIsConnectingCalendar(true);
    setCalendarError(null);
    try {
      const response = await fetch(API_ENDPOINTS.googleCalendarConnect, {
        headers: { ...API_HEADERS, Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok || !data.authorize_url) {
        throw new Error(data.error || data.message || 'Failed to start Google Calendar connect');
      }
      window.location.href = data.authorize_url;
    } catch (error) {
      setCalendarError(error instanceof Error ? error.message : 'Could not connect calendar');
      setIsConnectingCalendar(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    if (!token) return;
    setIsDisconnectingCalendar(true);
    setCalendarError(null);
    try {
      const response = await fetch(API_ENDPOINTS.googleCalendarDisconnect, {
        method: 'DELETE',
        headers: { ...API_HEADERS, Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || data.message || 'Failed to disconnect calendar');
      }
      setCalendarMessage('Google Calendar disconnected.');
      await refreshUserProfile();
    } catch (error) {
      setCalendarError(error instanceof Error ? error.message : 'Could not disconnect calendar');
    } finally {
      setIsDisconnectingCalendar(false);
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setDeleteError(null);

    try {
      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(API_ENDPOINTS.profile, {
        method: 'DELETE',
        headers: {
          ...API_HEADERS,
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        // Logout the user and redirect to home page
        logout();
        router.push('/');
      } else {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete account');
      }
    } catch (error) {
      console.error('Error deleting account:', error);
      setDeleteError(error instanceof Error ? error.message : 'An unexpected error occurred');
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setEditError(null);
    setEditSuccess(false);

    try {
      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(API_ENDPOINTS.profile, {
        method: 'PATCH',
        headers: {
          ...API_HEADERS,
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
        }),
      });

      if (response.ok) {
        // Update user context
        await refreshUserProfile();
        setEditSuccess(true);
        setShowEditModal(false);
        
        // Reset success message after 3 seconds
        setTimeout(() => setEditSuccess(false), 3000);
      } else {
        const data = await response.json();
        throw new Error(data.error || data.message || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      setEditError(error instanceof Error ? error.message : 'An unexpected error occurred');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsChangingPassword(true);
    setPasswordError(null);
    setPasswordSuccess(false);

    // Validate passwords
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      setIsChangingPassword(false);
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long');
      setIsChangingPassword(false);
      return;
    }

    try {
      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(`${API_ENDPOINTS.profile}/password`, {
        method: 'POST',
        headers: {
          ...API_HEADERS,
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });

      if (response.ok) {
        setPasswordSuccess(true);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        
        // Reset success message after 3 seconds
        setTimeout(() => setPasswordSuccess(false), 3000);
      } else {
        const data = await response.json();
        throw new Error(data.error || data.message || 'Failed to change password');
      }
    } catch (error) {
      console.error('Error changing password:', error);
      setPasswordError(error instanceof Error ? error.message : 'An unexpected error occurred');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md mx-auto bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground">Your Profile</h2>
              <button
                onClick={() => setShowEditModal(true)}
                className="inline-flex items-center px-3 py-1.5 border border-primary text-primary rounded-md hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring text-sm transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
                Edit
              </button>
            </div>

            {editSuccess && (
              <div className="mb-4 p-2 bg-success/10 text-success text-sm rounded-lg border border-success/20">
                Profile updated successfully!
              </div>
            )}

            {passwordSuccess && (
              <div className="mb-4 p-2 bg-success/10 text-success text-sm rounded-lg border border-success/20">
                Password changed successfully!
              </div>
            )}

            {user && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground">Email</label>
                  <div className="mt-1 text-foreground">{user.email || 'User email unavailable'}</div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-muted-foreground">Name</label>
                  <div className="mt-1 text-foreground">
                    {user.first_name || user.last_name
                      ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                      : 'Not provided'}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-muted-foreground">Account Type</label>
                  <div className="mt-1 text-foreground">
                    {user.is_premium ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-medium bg-primary/10 text-primary">
                        Premium
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-medium bg-surface-muted text-muted-foreground">
                        Free
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-muted-foreground">Created</label>
                  <div className="mt-1 text-foreground">
                    {new Date(user.created_at).toLocaleDateString()}
                  </div>
                </div>

                {user.subscription && (
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground">Subscription</label>
                    <div className="mt-1 text-foreground">
                      <p><span className="font-medium">Plan:</span> {user.subscription.plan_type}</p>
                      <p><span className="font-medium">Status:</span> {user.subscription.status}</p>
                      {user.subscription.end_date && (
                        <p>
                          <span className="font-medium">Renews/Expires:</span> {new Date(user.subscription.end_date).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-6 border-t border-border">
                  <h3 className="text-lg font-medium text-foreground">Calendar</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Connect Google Calendar to suggest open meeting times (free/busy only — event
                    details stay private).
                  </p>
                  {calendarMessage && (
                    <div className="mt-3 p-2 bg-success/10 text-success text-sm rounded-lg border border-success/20">
                      {calendarMessage}
                    </div>
                  )}
                  {calendarError && (
                    <div className="mt-3 p-2 bg-error/10 text-error text-sm rounded-lg border border-error/20">
                      {calendarError}
                    </div>
                  )}
                  <div className="mt-4 space-y-3">
                    {user.google_calendar_connected ? (
                      <>
                        <p className="text-sm text-foreground">
                          Status:{' '}
                          <span className="font-medium text-success">Connected</span>
                        </p>
                        <button
                          onClick={handleDisconnectCalendar}
                          disabled={isDisconnectingCalendar}
                          className="w-full inline-flex justify-center py-2 px-4 border border-border rounded-md shadow-sm text-sm font-medium text-foreground bg-surface hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring transition-colors disabled:opacity-50"
                        >
                          {isDisconnectingCalendar ? 'Disconnecting…' : 'Disconnect Google Calendar'}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={handleConnectCalendar}
                        disabled={isConnectingCalendar}
                        className="w-full inline-flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring transition-colors disabled:opacity-50"
                      >
                        {isConnectingCalendar ? 'Redirecting…' : 'Connect Google Calendar'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-6 border-t border-border">
                  <h3 className="text-lg font-medium text-foreground">Account Actions</h3>

                  <div className="mt-4 space-y-4">
                    <button
                      onClick={() => setIsEditing(true)}
                      className="w-full inline-flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring transition-colors"
                    >
                      Change Password
                    </button>

                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="w-full inline-flex justify-center py-2 px-4 border border-error/30 rounded-md shadow-sm text-sm font-medium text-error bg-surface hover:bg-error/10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-error transition-colors"
                    >
                      Delete Account
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Password change form */}
        {isEditing && (
          <div className="mt-6 max-w-md mx-auto bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-foreground">Change Password</h2>
                <button
                  onClick={() => setIsEditing(false)}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {passwordError && (
                <div className="mb-4 p-2 bg-error/10 text-error text-sm rounded-lg border border-error/20">
                  {passwordError}
                </div>
              )}

              <form onSubmit={handleChangePassword}>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="current-password" className="block text-sm font-medium text-muted-foreground">
                      Current Password
                    </label>
                    <input
                      type="password"
                      id="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1 block w-full px-3 py-2 rounded-lg border border-border bg-surface text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring sm:text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="new-password" className="block text-sm font-medium text-muted-foreground">
                      New Password
                    </label>
                    <input
                      type="password"
                      id="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1 block w-full px-3 py-2 rounded-lg border border-border bg-surface text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring sm:text-sm"
                      required
                      minLength={8}
                    />
                  </div>

                  <div>
                    <label htmlFor="confirm-password" className="block text-sm font-medium text-muted-foreground">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      id="confirm-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 block w-full px-3 py-2 rounded-lg border border-border bg-surface text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring sm:text-sm"
                      required
                    />
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={isChangingPassword}
                      className="w-full inline-flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring disabled:opacity-50 transition-colors"
                    >
                      {isChangingPassword ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-primary-foreground" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Changing Password...
                        </>
                      ) : (
                        'Change Password'
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Profile Modal */}
        {showEditModal && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-black/50 backdrop-blur-sm"></div>
              </div>

              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

              <div className="inline-block align-bottom bg-surface border border-border rounded-xl text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="sm:flex sm:items-start">
                    <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                      <h3 className="text-lg leading-6 font-medium text-foreground">
                        Edit Profile
                      </h3>

                      {editError && (
                        <div className="mt-3 p-2 bg-error/10 text-error text-sm rounded-lg border border-error/20">
                          {editError}
                        </div>
                      )}

                      <form onSubmit={handleSaveProfile} className="mt-4">
                        <div className="mb-4">
                          <label htmlFor="firstName" className="block text-sm font-medium text-muted-foreground mb-1">
                            First Name
                          </label>
                          <input
                            type="text"
                            id="firstName"
                            name="firstName"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            className="shadow-sm block w-full sm:text-sm rounded-lg border border-border bg-surface text-foreground px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring"
                          />
                        </div>

                        <div className="mb-4">
                          <label htmlFor="lastName" className="block text-sm font-medium text-muted-foreground mb-1">
                            Last Name
                          </label>
                          <input
                            type="text"
                            id="lastName"
                            name="lastName"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            className="shadow-sm block w-full sm:text-sm rounded-lg border border-border bg-surface text-foreground px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring"
                          />
                        </div>

                        <div className="mt-5 sm:mt-4 sm:flex sm:flex-row-reverse">
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary text-base font-medium text-primary-foreground hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 transition-colors"
                          >
                            {isSaving ? (
                              <>
                                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-primary-foreground" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Saving...
                              </>
                            ) : (
                              'Save Changes'
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowEditModal(false)}
                            className="mt-3 w-full inline-flex justify-center rounded-md border border-border shadow-sm px-4 py-2 bg-surface text-base font-medium text-foreground hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring sm:mt-0 sm:w-auto sm:text-sm transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Account Confirmation Modal */}
        {showDeleteModal && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-black/50 backdrop-blur-sm"></div>
              </div>

              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

              <div className="inline-block align-bottom bg-surface border border-border rounded-xl text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="sm:flex sm:items-start">
                    <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-error/10 sm:mx-0 sm:h-10 sm:w-10">
                      <svg className="h-6 w-6 text-error" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
                      <h3 className="text-lg leading-6 font-medium text-foreground">Delete Account</h3>
                      <div className="mt-2">
                        <p className="text-sm text-muted-foreground">
                          Are you sure you want to delete your account? All of your data will be permanently removed.
                          This action cannot be undone.
                        </p>

                        {deleteError && (
                          <div className="mt-3 p-2 bg-error/10 text-error text-sm rounded-lg">
                            {deleteError}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-surface-muted px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDeleteAccount}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-error text-base font-medium text-white hover:bg-error/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-error sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 transition-colors"
                  >
                    {isDeleting ? (
                      <>
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Deleting...
                      </>
                    ) : (
                      'Delete'
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setShowDeleteModal(false)}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-border shadow-sm px-4 py-2 bg-surface text-base font-medium text-foreground hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
