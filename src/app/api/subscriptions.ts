import { API_ENDPOINTS } from '../config';

export interface Plan {
  id: string;
  name: string;
  description: string;
  price: number;
  interval: string | null;
  currency: string;
  features: string[];
  popular?: boolean;
}

// Fallback plan list mirroring backend/src/services/stripeService.ts PLAN_DETAILS.
// Both /pricing and /subscription hydrate from GET /api/v1/payments/plans.
export const DEFAULT_PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Basic features with limited usage',
    price: 0,
    interval: null,
    currency: 'usd',
    features: [
      'Create up to 3 meeting requests per month',
      'Basic meeting locations',
      'Email notifications',
    ],
    popular: false,
  },
  {
    id: 'basic',
    name: 'Basic',
    description: 'Enhanced features for casual users',
    price: 4.99,
    interval: 'month',
    currency: 'usd',
    features: [
      'Unlimited meeting requests',
      'Enhanced location recommendations',
      'Priority support',
      'SMS notifications',
    ],
    popular: false,
  },
  {
    id: 'premium',
    name: 'Premium',
    description: 'Pro features for power users',
    price: 9.99,
    interval: 'month',
    currency: 'usd',
    features: [
      'All Basic features',
      'Advanced location filtering',
      'Custom meeting preferences',
      'Team collaboration',
      'Priority support',
    ],
    popular: true,
  },
];

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  current_period_start: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateSubscriptionRequest {
  plan_id: string;
  payment_provider: string;
  payment_id?: string;
}

export interface CreateCheckoutSessionRequest {
  price_id: string;
  success_url: string;
  cancel_url: string;
}

export interface CheckoutResponse {
  checkout_url: string;
}

// Helper function to handle API responses
const handleResponse = async (response: Response) => {
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `API error: ${response.status}`);
  }
  return response.json();
};

// Create base URL for payments endpoints
const PAYMENTS_BASE_URL = `${API_ENDPOINTS.login.split('/auth')[0]}/payments`;

// Get canonical plan definitions from the backend (falls back to DEFAULT_PLANS).
export const getPlans = async (): Promise<Plan[]> => {
  try {
    const response = await fetch(`${PAYMENTS_BASE_URL}/plans`, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return DEFAULT_PLANS;
    const data = await response.json();
    return Array.isArray(data) && data.length > 0 ? (data as Plan[]) : DEFAULT_PLANS;
  } catch {
    return DEFAULT_PLANS;
  }
};

// Get all subscriptions for the current user
export const getUserSubscriptions = async (token: string): Promise<Subscription[]> => {
  const response = await fetch(`${PAYMENTS_BASE_URL}/subscriptions`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  return handleResponse(response);
};

// Get a specific subscription
export const getSubscription = async (id: string, token: string): Promise<Subscription> => {
  const response = await fetch(`${PAYMENTS_BASE_URL}/subscriptions/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  return handleResponse(response);
};

// Create a new subscription (for free plans only)
export const createSubscription = async (
  data: CreateSubscriptionRequest,
  token: string
): Promise<Subscription> => {
  const response = await fetch(`${PAYMENTS_BASE_URL}/subscriptions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  return handleResponse(response);
};

// Create a Stripe checkout session
export const createCheckoutSession = async (
  data: CreateCheckoutSessionRequest,
  token: string
): Promise<CheckoutResponse> => {
  const response = await fetch(`${PAYMENTS_BASE_URL}/checkout`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  return handleResponse(response);
};

// Cancel a subscription
export const cancelSubscription = async (id: string, token: string): Promise<Subscription> => {
  const response = await fetch(`${PAYMENTS_BASE_URL}/subscriptions/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  return handleResponse(response);
};
