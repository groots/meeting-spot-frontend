'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import CreateRequestForm from '@/components/CreateRequestForm';
import { useAuth } from '@/app/contexts/AuthContext';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import { API_ENDPOINTS, API_HEADERS } from '@/app/config';
import { createContact } from '@/app/api/contacts';

export default function CreatePage() {
  const router = useRouter();
  const { user, token } = useAuth();
  const [defaultContactId, setDefaultContactId] = useState('');

  useEffect(() => {
    const contactId = new URLSearchParams(window.location.search).get('contactId');
    if (contactId) setDefaultContactId(contactId);
  }, []);

  const handleSubmit = async (data: {
    address_a: string;
    location_type: string;
    contact_method: string;
    contact_info: string;
    selection_mode: 'owner' | 'mutual';
    time_of_day: '' | 'morning' | 'afternoon' | 'evening';
    address_a_lat?: number;
    address_a_lon?: number;
    save_contact?: boolean;
    contact_name?: string;
  }) => {
    if (!token) {
      console.error('No token found in auth state');
      throw new Error('Not authenticated');
    }

    console.log('Using token from auth state:', token);

    const headers = {
      ...API_HEADERS,
      'Authorization': `Bearer ${token}`,
    };

    console.log('Request headers:', headers);
    console.log('Request URL:', API_ENDPOINTS.meetingRequests);

    const requestData = {
      address_a: data.address_a,
      location_type: data.location_type,
      user_b_contact_type: data.contact_method.toLowerCase(),
      user_b_contact: data.contact_info,
      selection_mode: data.selection_mode,
    };

    // Only send a time-of-day preference when the user picked one (Any = omit).
    if (data.time_of_day) {
      Object.assign(requestData, { time_of_day: data.time_of_day });
    }

    // Add coordinates if available
    if (data.address_a_lat !== undefined && data.address_a_lon !== undefined) {
      Object.assign(requestData, {
        address_a_lat: data.address_a_lat,
        address_a_lon: data.address_a_lon
      });
    }

    console.log('Request data:', requestData);

    try {
      const response = await fetch(API_ENDPOINTS.meetingRequests, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestData),
        mode: 'cors',
        credentials: 'same-origin',
      });

      console.log('Response status:', response.status);
      console.log('Response headers:', Object.fromEntries(response.headers.entries()));

      const responseText = await response.text();
      console.log('Raw response:', responseText);

      if (!response.ok) {
        let error;
        try {
          error = JSON.parse(responseText);
        } catch {
          error = {
            message: responseText ||
              (response.status === 500 ?
                'Server error. This might be due to missing required fields or incorrect data format.' :
                'Failed to create meeting request')
          };
        }
        console.error('Request failed:', error);
        throw new Error(error.message || error.error || 'Failed to create meeting request');
      }

      const result = JSON.parse(responseText);
      console.log('Request succeeded:', result);

      // Best-effort contact save when the premium organizer opted in.
      if (data.save_contact && user?.is_premium && data.contact_info) {
        const isEmail = data.contact_method.toLowerCase() === 'email';
        const fallbackName = isEmail
          ? data.contact_info.split('@')[0]
          : data.contact_info;
        void createContact(
          {
            name: data.contact_name || fallbackName,
            email: isEmail ? data.contact_info : undefined,
            phone: !isEmail ? data.contact_info : undefined,
          },
          token
        ).catch((err) => console.error('Failed to save contact during create:', err));
      }

      router.push(`/meeting/${result.request_id}`);
    } catch (error) {
      console.error('Request error:', error);
      throw error;
    }
  };

  return (
    <ProtectedRoute>
      <div className="container mx-auto px-4 py-8">
        <CreateRequestForm
          defaultContactId={defaultContactId}
          canSaveContact={Boolean(user?.is_premium)}
          onSubmit={handleSubmit}
        />
      </div>
    </ProtectedRoute>
  );
}
