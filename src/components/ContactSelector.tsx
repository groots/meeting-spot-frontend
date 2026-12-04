import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { getContacts } from "@/app/api/contacts";
import { useAuth } from "@/app/contexts/AuthContext";
import type { Contact } from '@/app/api/contacts';

type ContactSelectorProps = {
  defaultContactInfo?: string;
  defaultContactType?: string;
  defaultContactId?: string;
  onChange: (info: string, type: string) => void;
  onSavePreferenceChange?: (pref: { shouldSave: boolean; name: string }) => void;
  error?: string;
  saveContact?: boolean;
};

export default function ContactSelector({
  defaultContactInfo = '',
  defaultContactType = 'email',
  defaultContactId = '',
  onChange,
  onSavePreferenceChange,
  error,
  saveContact = false,
}: ContactSelectorProps) {
  const { token, user } = useAuth();
  const isPremium = Boolean(user?.is_premium);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [useExistingContact, setUseExistingContact] = useState(Boolean(defaultContactId));
  const [selectedContactId, setSelectedContactId] = useState<string>(defaultContactId);
  const [existingChannel, setExistingChannel] = useState<'email' | 'phone'>('email');
  const [contactInfo, setContactInfo] = useState(defaultContactInfo);
  const [contactType, setContactType] = useState<'email' | 'phone'>(
    defaultContactType.toLowerCase() === 'phone' ? 'phone' : 'email'
  );
  const [contactName, setContactName] = useState('');
  const [shouldSaveContact, setShouldSaveContact] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);

  // Sync initial default values once on mount
  useEffect(() => {
    if (defaultContactInfo) {
      onChange(defaultContactInfo, defaultContactType.toLowerCase() === 'phone' ? 'phone' : 'email');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only load saved contacts for premium users
  useEffect(() => {
    if (token && user?.id && isPremium) {
      setLoadingContacts(true);
      getContacts(token)
        .then((data) => {
          setContacts(Array.isArray(data) ? data : []);
          setLoadingError(null);
        })
        .catch((err) => {
          console.error('Failed to load contacts:', err);
          setLoadingError('Failed to load saved contacts');
          setContacts([]);
        })
        .finally(() => {
          setLoadingContacts(false);
        });
    } else {
      setContacts([]);
      setUseExistingContact(false);
    }
  }, [token, user?.id, isPremium]);

  const contactsArray = useMemo(() => (Array.isArray(contacts) ? contacts : []), [contacts]);

  // Auto-select contact when ?contactId=... or matching defaultContactInfo is provided
  useEffect(() => {
    if (!contactsArray.length) return;

    const byId = defaultContactId
      ? contactsArray.find((c) => c.id === defaultContactId)
      : undefined;
    const byInfo =
      !byId && defaultContactInfo
        ? contactsArray.find(
            (c) =>
              (contactType === 'email' && c.email === defaultContactInfo) ||
              (contactType === 'phone' && c.phone === defaultContactInfo)
          )
        : undefined;

    const match = byId || byInfo;
    if (match) {
      const channel: 'email' | 'phone' = match.email ? 'email' : 'phone';
      const value = channel === 'email' ? match.email || '' : match.phone || '';
      setUseExistingContact(true);
      setSelectedContactId(match.id);
      setExistingChannel(channel);
      if (value) {
        onChange(value, channel);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactsArray, defaultContactId]);

  const selectedContact = useMemo(
    () => contactsArray.find((c) => c.id === selectedContactId) || null,
    [contactsArray, selectedContactId]
  );

  const handleSelectExistingContact = (contactId: string) => {
    setSelectedContactId(contactId);
    const contact = contactsArray.find((c) => c.id === contactId);
    if (!contact) return;
    const channel: 'email' | 'phone' = contact.email ? 'email' : 'phone';
    const value = channel === 'email' ? contact.email || '' : contact.phone || '';
    setExistingChannel(channel);
    onChange(value, channel);
  };

  const handleExistingChannelChange = (channel: 'email' | 'phone') => {
    if (!selectedContact) return;
    const value = channel === 'email' ? selectedContact.email || '' : selectedContact.phone || '';
    setExistingChannel(channel);
    onChange(value, channel);
  };

  const handleContactTypeChange = (newType: 'email' | 'phone') => {
    setContactType(newType);
    onChange(contactInfo, newType);
  };

  const handleContactInfoChange = (newInfo: string) => {
    setContactInfo(newInfo);
    onChange(newInfo, contactType);
  };

  const handleToggleSave = (checked: boolean) => {
    setShouldSaveContact(checked);
    onSavePreferenceChange?.({ shouldSave: checked, name: contactName });
  };

  const handleContactNameChange = (name: string) => {
    setContactName(name);
    onSavePreferenceChange?.({ shouldSave: shouldSaveContact, name });
  };

  return (
    <div className="space-y-4">
      {isPremium ? (
        <div className="flex items-center gap-4">
          <div className="flex items-center space-x-2">
            <input
              type="radio"
              id="existing"
              name="contactMode"
              value="existing"
              checked={useExistingContact}
              onChange={() => {
                setUseExistingContact(true);
                if (selectedContact) {
                  const val =
                    existingChannel === 'email'
                      ? selectedContact.email || selectedContact.phone || ''
                      : selectedContact.phone || selectedContact.email || '';
                  onChange(val, existingChannel);
                }
              }}
              className="border-border text-primary focus:ring-ring"
            />
            <Label htmlFor="existing" className="font-medium cursor-pointer">
              Use saved contact
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <input
              type="radio"
              id="new"
              name="contactMode"
              value="new"
              checked={!useExistingContact}
              onChange={() => {
                setUseExistingContact(false);
                onChange(contactInfo, contactType);
              }}
              className="border-border text-primary focus:ring-ring"
            />
            <Label htmlFor="new" className="font-medium cursor-pointer">
              Enter new guest
            </Label>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Want to save and reuse contacts across meetings?{' '}
          <Link href="/subscription?plan=premium" className="text-primary font-medium hover:underline">
            Upgrade to Premium &rarr;
          </Link>
        </p>
      )}

      {isPremium && useExistingContact ? (
        <div className="space-y-3">
          {contactsArray.length > 0 ? (
            <>
              <select
                onChange={(e) => handleSelectExistingContact(e.target.value)}
                value={selectedContactId || ''}
                className="w-full rounded-lg border border-border bg-surface p-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-colors"
              >
                <option value="" disabled>
                  Select a saved contact
                </option>
                {contactsArray.map((contact) => {
                  const channels = [contact.email ? 'Email' : null, contact.phone ? 'Phone' : null]
                    .filter(Boolean)
                    .join(' / ');
                  return (
                    <option key={contact.id} value={contact.id}>
                      {contact.name || contact.email || contact.phone}
                      {channels ? ` (${channels})` : ''}
                    </option>
                  );
                })}
              </select>

              {selectedContact && selectedContact.email && selectedContact.phone && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-muted p-3 text-sm">
                  <span className="font-medium text-foreground">Send invite via:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="existingChannel"
                      checked={existingChannel === 'email'}
                      onChange={() => handleExistingChannelChange('email')}
                      className="border-border text-primary focus:ring-ring"
                    />
                    <span>Email ({selectedContact.email})</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="existingChannel"
                      checked={existingChannel === 'phone'}
                      onChange={() => handleExistingChannelChange('phone')}
                      className="border-border text-primary focus:ring-ring"
                    />
                    <span>SMS ({selectedContact.phone})</span>
                  </label>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-muted-foreground p-3 bg-surface-muted border border-border rounded-lg">
              {loadingContacts ? (
                <div className="flex items-center justify-center py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground mr-2" />
                  <span>Loading your contacts...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-2 space-y-2">
                  <span>You don&apos;t have any saved contacts yet.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setUseExistingContact(false)}
                  >
                    Enter a new guest instead
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex-1 space-y-1">
              <Label htmlFor="contactType" className="text-sm">
                Invite Method
              </Label>
              <select
                id="contactType"
                value={contactType}
                onChange={(e) => handleContactTypeChange(e.target.value as 'email' | 'phone')}
                className="w-full rounded-lg border border-border bg-surface p-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-colors"
              >
                <option value="email">Email</option>
                <option value="phone">Phone (SMS)</option>
              </select>
            </div>

            <div className="flex-1 space-y-1">
              <Label htmlFor="contactInfo" className="text-sm">
                {contactType === 'email' ? 'Guest Email Address' : 'Guest Phone Number'}
              </Label>
              <Input
                id="contactInfo"
                type={contactType === 'email' ? 'email' : 'tel'}
                placeholder={
                  contactType === 'email' ? 'guest@example.com' : '+1 (555) 555-5555'
                }
                value={contactInfo}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  handleContactInfoChange(e.target.value)
                }
              />
            </div>
          </div>

          {saveContact && isPremium && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="saveContact"
                  checked={shouldSaveContact}
                  onChange={(e) => handleToggleSave(e.target.checked)}
                  className="border-border text-primary focus:ring-ring mr-2"
                />
                <Label htmlFor="saveContact" className="text-sm cursor-pointer">
                  Save this guest to my contacts for future meetings
                </Label>
              </div>

              {shouldSaveContact && (
                <div className="space-y-1">
                  <Label htmlFor="contactName" className="text-sm">
                    Contact Name
                  </Label>
                  <Input
                    id="contactName"
                    type="text"
                    placeholder="Alex Rivera"
                    value={contactName}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      handleContactNameChange(e.target.value)
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mt-2 text-error text-sm bg-error/10 p-2 rounded-lg border border-error/20">
          {error}
        </div>
      )}

      {loadingError && (
        <div className="mt-2 text-error text-sm bg-error/10 p-2 rounded-lg border border-error/20">
          {loadingError}
        </div>
      )}
    </div>
  );
}
