'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import LocationButton from './LocationButton';
import ContactSelector from './ContactSelector';
import LocationTypeSelector from './LocationTypeSelector';
import { geocodeAddress, fallbackGeocodeAddress } from '@/utils/geocoding';

// Define categories matching backend
export const PLACE_CATEGORIES = {
  "Restaurant / Food": "A food establishment serving sit-down meals",
  "Cafe": "A place primarily serving coffee and light refreshments",
  "Bar": "A place serving alcoholic beverages",
  "Meeting Space": "A shared office or meeting room",
  "Hotel": "Accommodation with meeting facilities",
  "Park": "An outdoor recreational area or garden",
  "Library": "A quiet public space with study areas",
  "Other": "Any other type of meeting location"
};

// Define specific subcategories for food preference
export const FOOD_SUBCATEGORIES = [
  "Any Food",
  "American",
  "Italian",
  "Chinese",
  "Mexican",
  "Japanese",
  "Thai",
  "Indian",
  "Mediterranean",
  "Vegetarian/Vegan",
  "Fast Food",
  "Bakery",
  "Seafood",
  "BBQ/Steakhouse",
  "Pizza",
  "Brunch/Breakfast",
  "Other"
];

// Time-of-day windows the backend understands ('' = no preference / Any).
export const TIME_OF_DAY_OPTIONS: Array<{ value: '' | 'morning' | 'afternoon' | 'evening'; label: string }> = [
  { value: '', label: 'Any time' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

export interface CreateRequestFormProps {
  defaultContactId?: string;
  canSaveContact?: boolean;
  onSubmit: (data: {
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
  }) => Promise<void>;
}

// Multistep form component
export default function CreateRequestForm({
  defaultContactId = '',
  canSaveContact = false,
  onSubmit,
}: CreateRequestFormProps) {
  // Form state
  const [address, setAddress] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [category, setCategory] = useState(Object.keys(PLACE_CATEGORIES)[0]);
  const [subcategory, setSubcategory] = useState(FOOD_SUBCATEGORIES[0]);
  const [timeOfDay, setTimeOfDay] = useState<'' | 'morning' | 'afternoon' | 'evening'>('');
  const [contactMethod, setContactMethod] = useState('EMAIL');
  const [contactInfo, setContactInfo] = useState('');
  const [saveNewContact, setSaveNewContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [selectionMode, setSelectionMode] = useState<'owner' | 'mutual'>('owner');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [coords, setCoords] = useState<{ lat?: number; lon?: number }>({});
  const [geocodingInProgress, setGeocodingInProgress] = useState(false);

  // Step state
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 3;

  // Step validation
  const canAdvanceStep1 = !!address;
  const canAdvanceStep2 = true; // Category always has a default value
  const canAdvanceStep3 = !!contactInfo;

  const nextStep = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    if (!address) {
      setError('Please enter your address');
      setIsLoading(false);
      setCurrentStep(1);
      return;
    }

    if (!contactInfo) {
      setError('Please enter contact information');
      setIsLoading(false);
      setCurrentStep(3);
      return;
    }

    // Ensure coordinates are present
    if (!coords.lat || !coords.lon) {
      setError('Location information is incomplete. Please try using the "Use my current location" button again or enter a valid address that can be found on Google Maps.');
      setIsLoading(false);
      setCurrentStep(1);
      return;
    }

    try {
      // For restaurants, append the chosen cuisine as "Category: Cuisine" so the
      // backend can apply it as a Places keyword. "Any Food"/"Other" carry no
      // cuisine, so we send the bare category.
      const hasCuisine =
        category === 'Restaurant / Food' &&
        subcategory !== 'Any Food' &&
        subcategory !== 'Other';
      const locationType = hasCuisine ? `${category}: ${subcategory}` : category;

      await onSubmit({
        address_a: address,
        location_type: locationType,
        contact_method: contactMethod,
        contact_info: contactInfo,
        selection_mode: selectionMode,
        time_of_day: timeOfDay,
        address_a_lat: coords.lat,
        address_a_lon: coords.lon,
        save_contact: saveNewContact,
        contact_name: contactName.trim() || undefined,
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to create meeting request');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocationSuccess = (address: string, lat: number, lng: number) => {
    setAddress(address);
    setAddressInput(address);
    setCoords({ lat, lon: lng });
  };

  const handleLocationError = (errorMessage: string) => {
    setError(`Location error: ${errorMessage}`);
  };

  const handleContactChange = (info: string, method: string) => {
    setContactInfo(info);
    setContactMethod(method);
  };

  // Debounced geocoding when address changes
  useEffect(() => {
    // Skip empty addresses and avoid geocoding when already in progress
    if (!addressInput || geocodingInProgress) return;

    // Set a timeout to avoid too many API calls
    const timeoutId = setTimeout(async () => {
      setGeocodingInProgress(true);
      try {
        // Try to use our backend geocoding service first
        let result = await geocodeAddress(addressInput);

        // If backend geocoding fails, try fallback to direct Google Maps API
        if (!result) {
          console.log("Backend geocoding failed, trying fallback...");
          result = await fallbackGeocodeAddress(addressInput);
        }

        if (result) {
          setAddress(addressInput);
          setCoords({ lat: result.lat, lon: result.lng });
          setError(''); // Clear any previous error
        } else {
          setError('Unable to find coordinates for this address. Please try a different address or use the "Get Current Location" button.');
        }
      } catch (err) {
        console.error("Geocoding error:", err);
        setError('Error looking up address. Please try again or use the "Get Current Location" button.');
      } finally {
        setGeocodingInProgress(false);
      }
    }, 1000); // 1 second debounce

    return () => clearTimeout(timeoutId);
  }, [addressInput]);

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAddressInput(e.target.value);
    // Clear previously geocoded address/coords so the user cannot advance with stale coordinates.
    if (address || coords.lat !== undefined || coords.lon !== undefined) {
      setAddress('');
      setCoords({});
    }
  };

  // Form progress bar
  const ProgressBar = () => (
    <div className="mb-8">
      <div className="h-2 w-full bg-surface-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-primary transition-all duration-300 ease-in-out"
          style={{ width: `${(currentStep / totalSteps) * 100}%` }}
        />
      </div>
      <p className="text-sm text-muted-foreground mt-2 text-right">{`Step ${currentStep} of ${totalSteps}`}</p>
    </div>
  );

  return (
    <div className="w-full max-w-4xl mx-auto bg-surface p-8 rounded-2xl shadow-sm border border-border">
      <h1 className="text-2xl font-bold mb-2 text-center text-foreground">Create Meeting Request</h1>
      <p className="text-muted-foreground text-center mb-6">Find the perfect middle ground between you and a contact</p>

      <ProgressBar />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Location */}
        {currentStep === 1 && (
          <div className="space-y-4 min-h-[240px]">
            <h2 className="text-xl font-semibold text-foreground">Step 1: Your Location</h2>
            <p className="text-muted-foreground mb-4">Enter your starting location</p>

            <div className="space-y-2">
              <Label htmlFor="address">Your Address</Label>
              <div className="space-y-2">
                <Input
                  id="address"
                  name="address"
                  placeholder="Enter your address"
                  value={addressInput}
                  onChange={handleAddressChange}
                  disabled={isLoading}
                />
                {geocodingInProgress && (
                  <p className="text-xs text-info">Looking up location...</p>
                )}
                {coords.lat && coords.lon && (
                  <p className="text-xs text-success">✓ Coordinates found</p>
                )}
                <LocationButton
                  onLocationSuccess={handleLocationSuccess}
                  onLocationError={handleLocationError}
                  isLoading={isLoading || geocodingInProgress}
                />
              </div>
            </div>

            <div className="flex justify-end mt-6">
              <Button
                type="button"
                onClick={nextStep}
                disabled={!canAdvanceStep1}
              >
                Next Step
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Preferences */}
        {currentStep === 2 && (
          <div className="space-y-4 min-h-[240px]">
            <h2 className="text-xl font-semibold text-foreground">Step 2: Meeting Preferences</h2>
            <p className="text-muted-foreground mb-4">Select what type of place you'd like to meet at</p>

            <LocationTypeSelector
              selectedType={category}
              onChange={setCategory}
              disabled={isLoading}
            />

            {category === 'Restaurant / Food' && (
              <div className="space-y-2 mt-4">
                <Label htmlFor="subcategory">Specific Food Preference</Label>
                <select
                  id="subcategory"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                  disabled={isLoading}
                >
                  {FOOD_SUBCATEGORIES.map((subcat) => (
                    <option key={subcat} value={subcat}>{subcat}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2 mt-6">
              <Label>What time of day will you meet?</Label>
              <p className="text-sm text-muted-foreground">
                We&apos;ll only suggest places open during this part of the day.
              </p>
              <div className="flex flex-wrap gap-2">
                {TIME_OF_DAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value || 'any'}
                    type="button"
                    onClick={() => setTimeOfDay(opt.value)}
                    disabled={isLoading}
                    className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${
                      timeOfDay === opt.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-foreground hover:border-primary/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 mt-6">
              <Label>Who decides the spot?</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    selectionMode === 'owner'
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="selectionMode"
                      value="owner"
                      checked={selectionMode === 'owner'}
                      onChange={() => setSelectionMode('owner')}
                      disabled={isLoading}
                      className="mt-1 border-border text-primary focus:ring-ring"
                    />
                    <span>
                      <span className="block font-medium text-foreground">I&apos;ll choose the spot</span>
                      <span className="block text-sm text-muted-foreground">
                        You pick the final meeting place once suggestions are ready.
                      </span>
                    </span>
                  </div>
                </label>
                <label
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    selectionMode === 'mutual'
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="selectionMode"
                      value="mutual"
                      checked={selectionMode === 'mutual'}
                      onChange={() => setSelectionMode('mutual')}
                      disabled={isLoading}
                      className="mt-1 border-border text-primary focus:ring-ring"
                    />
                    <span>
                      <span className="block font-medium text-foreground">Decide together</span>
                      <span className="block text-sm text-muted-foreground">
                        You both pick; it locks in when you agree on the same place.
                      </span>
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex justify-between mt-6">
              <Button
                type="button"
                onClick={prevStep}
                variant="outline"
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={nextStep}
                disabled={!canAdvanceStep2}
              >
                Next Step
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Contact Information */}
        {currentStep === 3 && (
          <div className="space-y-4 min-h-[240px]">
            <h2 className="text-xl font-semibold text-foreground">Step 3: Invite Your Guest</h2>
            <p className="text-muted-foreground mb-4">
              Who are you meeting? Enter their email or phone number to send the invite link.
            </p>

            <ContactSelector
              onChange={handleContactChange}
              onSavePreferenceChange={({ shouldSave, name }) => {
                setSaveNewContact(shouldSave);
                setContactName(name);
              }}
              defaultContactType={contactMethod}
              defaultContactInfo={contactInfo}
              defaultContactId={defaultContactId}
              saveContact={canSaveContact}
            />

            <div className="flex justify-between mt-6">
              <Button
                type="button"
                onClick={prevStep}
                variant="outline"
              >
                Back
              </Button>
              <Button
                type="submit"
                disabled={isLoading || !canAdvanceStep3}
              >
                {isLoading ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary-foreground border-t-transparent mr-2"></div>
                    Creating...
                  </div>
                ) : (
                  'Create Meeting'
                )}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 bg-error/10 border border-error/20 rounded-lg">
            <p className="text-sm text-error">{error}</p>
          </div>
        )}
      </form>
    </div>
  );
}
