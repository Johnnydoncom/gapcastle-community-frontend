/**
 * ALATPay (Wema Bank) web popup. The script is loaded only when a receiver chooses to pay
 * online, never on page load. The popup only ever gets public values (business id and
 * public key); the payment is confirmed server-side by the API before anything changes.
 */
type AlatpayPopup = { show: () => void; open?: () => void; close?: () => void };

declare global {
  interface Window {
    Alatpay?: { setup: (options: Record<string, unknown>) => AlatpayPopup };
  }
}

let loader: Promise<void> | null = null;

export function loadAlatpay(src: string): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("ALATPay runs in the browser only."));
  if (window.Alatpay) return Promise.resolve();

  loader ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => (window.Alatpay ? resolve() : reject(new Error("ALATPay did not load.")));
    script.onerror = () => {
      loader = null;
      script.remove();
      reject(new Error("Couldn't reach ALATPay. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });

  return loader;
}

/** The ALATPay transaction id from an onTransaction payload, wherever ALATPay put it. */
export function alatpayTransactionId(payload: unknown): string | null {
  const record = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : null);
  const root = record(payload);
  const data = record(root?.data);
  const nested = record(data?.data);
  const candidates = [data?.id, data?.transactionId, nested?.id, nested?.transactionId, root?.id, root?.transactionId];
  const id = candidates.find((value) => typeof value === "string" && /^[A-Za-z0-9_-]{6,80}$/.test(value));

  return typeof id === "string" ? id : null;
}
