import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidStripeRedirectUrl } from "./validateRedirect";

export interface StripePriceEntry {
  id: string;
  unitAmount: number;
  currency: "eur" | "usd";
  interval: "month" | "year";
}

export interface StripeCurrencyPrices {
  monthly: StripePriceEntry | null;
  annual: StripePriceEntry | null;
  savingsPercent: number | null;
}

export interface StripePricesMap {
  eur: StripeCurrencyPrices;
  usd: StripeCurrencyPrices;
}

export const DEFAULT_STRIPE_PRICES: StripePricesMap = {
  eur: {
    monthly: { id: "default-eur-monthly", unitAmount: 399, currency: "eur", interval: "month" },
    annual: { id: "default-eur-annual", unitAmount: 3499, currency: "eur", interval: "year" },
    savingsPercent: 27,
  },
  usd: {
    monthly: { id: "default-usd-monthly", unitAmount: 399, currency: "usd", interval: "month" },
    annual: { id: "default-usd-annual", unitAmount: 3499, currency: "usd", interval: "year" },
    savingsPercent: 27,
  },
};

export function formatStripeAmount(unitAmount: number, currency: "eur" | "usd"): string {
  const sym = currency === "usd" ? "$" : "€";
  return `${sym}${(unitAmount / 100).toFixed(2)}`;
}

let cachedPricesPromise: Promise<StripePricesMap> | null = null;

export function fetchStripePrices(): Promise<StripePricesMap> {
  if (cachedPricesPromise) return cachedPricesPromise;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return Promise.resolve(DEFAULT_STRIPE_PRICES);
  }

  cachedPricesPromise = fetch(`${supabaseUrl}/functions/v1/get-stripe-prices`, {
    method: "GET",
  })
    .then(async (res) => {
      if (!res.ok) return DEFAULT_STRIPE_PRICES;
      const data = await res.json();
      if (!data?.eur && !data?.usd) return DEFAULT_STRIPE_PRICES;
      return {
        eur: {
          monthly: data?.eur?.monthly ?? DEFAULT_STRIPE_PRICES.eur.monthly,
          annual: data?.eur?.annual ?? DEFAULT_STRIPE_PRICES.eur.annual,
          savingsPercent:
            typeof data?.eur?.savingsPercent === "number"
              ? data.eur.savingsPercent
              : DEFAULT_STRIPE_PRICES.eur.savingsPercent,
        },
        usd: {
          monthly: data?.usd?.monthly ?? DEFAULT_STRIPE_PRICES.usd.monthly,
          annual: data?.usd?.annual ?? DEFAULT_STRIPE_PRICES.usd.annual,
          savingsPercent:
            typeof data?.usd?.savingsPercent === "number"
              ? data.usd.savingsPercent
              : DEFAULT_STRIPE_PRICES.usd.savingsPercent,
        },
      } as StripePricesMap;
    })
    .catch(() => {
      cachedPricesPromise = null;
      return DEFAULT_STRIPE_PRICES;
    });

  return cachedPricesPromise;
}

export async function startStripeCheckout(
  supabase: SupabaseClient,
  plan: "monthly" | "annual",
  currency: "eur" | "usd" = "eur"
): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error("AUTH_REQUIRED");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const res = await fetch(`${supabaseUrl}/functions/v1/create-checkout-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      plan,
      currency,
      returnUrl: window.location.origin,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data?.url || !isValidStripeRedirectUrl(data.url)) {
    throw new Error(data?.error || "Failed to create checkout session");
  }

  return data.url;
}

export async function openStripeBillingPortal(supabase: SupabaseClient): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error("AUTH_REQUIRED");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const res = await fetch(`${supabaseUrl}/functions/v1/create-portal-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      returnUrl: window.location.origin,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data?.url || !isValidStripeRedirectUrl(data.url)) {
    throw new Error(data?.error || "Failed to open billing portal");
  }

  return data.url;
}
