import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidStripeRedirectUrl } from "./validateRedirect";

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
