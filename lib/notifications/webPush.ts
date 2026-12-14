import type { SupabaseClient } from "@supabase/supabase-js";

export const WEB_PUSH_PREFIX = "webpush:";

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getActiveWebPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

export async function subscribeBrowserPush(
  supabase: SupabaseClient,
  userId: string,
  vapidPublicKey: string
): Promise<PushSubscription> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
  }

  const token = `${WEB_PUSH_PREFIX}${JSON.stringify(subscription.toJSON())}`;
  const { error } = await supabase
    .from("user_tokens")
    .upsert(
      {
        user_id: userId,
        fcm_token: token,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,fcm_token" }
    );

  if (error) {
    throw error;
  }

  return subscription;
}

export async function unsubscribeBrowserPush(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const subscription = await getActiveWebPushSubscription();
  if (!subscription) return;

  const token = `${WEB_PUSH_PREFIX}${JSON.stringify(subscription.toJSON())}`;
  await subscription.unsubscribe();
  await supabase
    .from("user_tokens")
    .delete()
    .eq("user_id", userId)
    .eq("fcm_token", token);
}
