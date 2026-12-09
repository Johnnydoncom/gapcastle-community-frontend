"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Banknote, Check, CheckCircle2, Copy, CreditCard, Hourglass, Loader2, Lock, RefreshCw, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/form-fields";
import { TimeAgo } from "@/components/ui/time-ago";
import { alatpayTransactionId, loadAlatpay } from "@/lib/alatpay";
import { ApiError, api } from "@/lib/api";
import { naira } from "@/lib/delivery";
import type { AlatpayCheckout, ItemRequest, OrderDelivery, PaymentGatewayKey } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The receiver's delivery box on an order: the fee and how to pay it — online with ALATPay
 * (confirmed automatically, the default) or by bank transfer (checked by staff) — where
 * the payment is, and, once booked, the courier's tracking.
 */
export function DeliveryPanel({ order, onChanged }: { order: ItemRequest; onChanged: () => void }) {
  const delivery = order.delivery;
  if (!delivery) return null;

  const inProgress = order.status === "accepted";

  return (
    <div className="mt-2 space-y-2.5">
      {inProgress && <PaymentBox order={order} delivery={delivery} onChanged={onChanged} />}
      {delivery.shipment && <TrackingBox order={order} delivery={delivery} onChanged={onChanged} />}
    </div>
  );
}

function PaymentBox({ order, delivery, onChanged }: { order: ItemRequest; delivery: OrderDelivery; onChanged: () => void }) {
  const { quote, payment } = delivery;
  // An API without payment gateways (before ALATPay) only offers the bank transfer.
  const methods = payment.methods ?? (payment.bank?.ready ? [{ key: "bank_transfer" as const, label: "Bank transfer" }] : []);
  const [method, setMethod] = useState<PaymentGatewayKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const chosen = method && methods.some((option) => option.key === method) ? method : methods[0]?.key ?? null;
  const refresh = useRef(onChanged);
  useEffect(() => {
    refresh.current = onChanged;
  }, [onChanged]);

  // While ALATPay is still settling a payment, check back every few seconds for up to two minutes.
  useEffect(() => {
    if (!confirming || payment.status === "paid") return;
    let checks = 0;
    const timer = setInterval(() => {
      checks += 1;
      refresh.current();
      if (checks >= 15) {
        clearInterval(timer);
        setConfirming(false);
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [confirming, payment.status]);

  if (!quote) {
    return (
      <Notice tone="warn" icon={Hourglass}>
        <p><strong>Delivery fee: coming shortly.</strong> We&apos;ll show the exact amount here and email you. Nothing is due until then.</p>
      </Notice>
    );
  }

  if (payment.status === "paid") {
    return (
      <Notice tone="success" icon={CheckCircle2}>
        <p><strong>Delivery fee paid — {naira(quote.total)}{payment.gateway_label ? ` via ${payment.gateway_label}` : ""}.</strong> {delivery.shipment ? "Your item is booked with the courier." : "We'll book the courier as soon as the item is ready and send you the tracking number."}</p>
      </Notice>
    );
  }

  if (payment.status === "claimed") {
    return (
      <Notice tone="info" icon={Hourglass}>
        <p><strong>Checking your transfer of {naira(quote.total)}.</strong> This usually takes a few working hours — we&apos;ll email you as soon as it&apos;s confirmed.</p>
        {payment.payer && <p className="mt-0.5 opacity-80">Paid from: {payment.payer}</p>}
      </Notice>
    );
  }

  if (confirming) {
    return (
      <Notice tone="info" icon={Loader2}>
        <p><strong>Confirming your payment of {naira(quote.total)} with ALATPay…</strong> This page updates by itself — please don&apos;t pay again.</p>
      </Notice>
    );
  }

  const bank = payment.bank;

  return (
    <div className="overflow-hidden rounded-2xl border border-brand-yellow-300 bg-highlight-soft text-highlight-soft-foreground">
      <div className="flex items-start justify-between gap-3 px-3.5 pt-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider opacity-80">Delivery fee to pay</p>
          <p className="text-2xl font-extrabold">{naira(quote.total)}</p>
          <p className="text-[11px] opacity-80">{naira(quote.fee)} + {naira(quote.vat)} VAT · {delivery.courier}{delivery.package_size_label ? ` · ${delivery.package_size_label}` : ""}</p>
        </div>
        <Banknote className="mt-1 size-6 shrink-0 opacity-70" />
      </div>

      {payment.note && (
        <p className="mx-3.5 mt-2.5 flex gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> <span><strong>We couldn&apos;t confirm your last transfer.</strong> {payment.note}</span>
        </p>
      )}

      {methods.length > 1 && (
        <div role="radiogroup" aria-label="How do you want to pay?" className="mx-3.5 mt-3 grid grid-cols-2 gap-1 rounded-xl bg-card/70 p-1">
          {methods.map((option) => (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={chosen === option.key}
              onClick={() => setMethod(option.key)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition",
                chosen === option.key ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted",
              )}
            >
              {option.key === "alatpay" ? <CreditCard className="size-3.5" /> : <Banknote className="size-3.5" />}
              {option.key === "alatpay" ? "Pay online" : "Bank transfer"}
            </button>
          ))}
        </div>
      )}

      {chosen === "alatpay" && delivery.can_pay_online ? (
        <div className="px-3.5 pb-3.5 pt-3">
          <p className="text-xs opacity-90">Pay securely with ALATPay by Wema Bank — card, bank transfer, USSD or ALAT. Your payment is confirmed instantly and we book the courier straight away. ALATPay may add a small processing fee, shown before you pay.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <AlatpayButton order={order} amount={quote.total} onConfirming={setConfirming} onDone={onChanged} />
            <p className="flex items-center gap-1 text-[11px] opacity-80"><Lock className="size-3" /> Only pay through this button. Never pay the giver, a rider or anyone else.</p>
          </div>
        </div>
      ) : chosen === "bank_transfer" && bank?.ready ? (
        <>
          <dl className="mx-3.5 mt-3 divide-y divide-brand-yellow-300/60 rounded-xl bg-card/70 text-sm text-foreground">
            <CopyRow label="Bank" value={bank.bank_name} />
            <CopyRow label="Account number" value={bank.account_number} copy mono />
            <CopyRow label="Account name" value={bank.account_name} />
            <CopyRow label="Amount" value={naira(quote.total)} copyValue={String(Math.round(quote.total))} copy />
            <CopyRow label="Narration" value={payment.reference} copy mono />
          </dl>
          <p className="mx-3.5 mt-2 text-xs opacity-90">{bank.instructions}</p>
          <div className="flex flex-wrap items-center gap-2 px-3.5 pb-3.5 pt-3">
            {delivery.can_mark_paid && <MarkPaidDialog order={order} amount={quote.total} onDone={onChanged} />}
            <p className="text-[11px] opacity-80">Pay only to this account. Never pay the giver, a rider or anyone else.</p>
          </div>
        </>
      ) : (
        <p className="px-3.5 pb-3.5 pt-2 text-xs">Payment options are on their way — we&apos;ll email you when you can pay. Please don&apos;t pay anyone in the meantime.</p>
      )}
    </div>
  );
}

function TrackingBox({ order, delivery, onChanged }: { order: ItemRequest; delivery: OrderDelivery; onChanged: () => void }) {
  const shipment = delivery.shipment!;
  const [refreshing, setRefreshing] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const events = showAll ? shipment.events : shipment.events.slice(0, 3);

  async function refresh() {
    setRefreshing(true);
    try {
      const response = await api.post<{ message: string }>(`requests/${order.id}/tracking`);
      toast.success(response.message);
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not refresh tracking");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-bold"><Truck className="size-4 text-primary" /> {shipment.delivered_at ? "Delivered" : shipment.status ?? "Booked with the courier"}</p>
          {shipment.waybill && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              Redspeed waybill <span className="font-mono font-semibold text-foreground">{shipment.waybill}</span>
              <CopyButton value={shipment.waybill} label="Copy waybill number" />
            </p>
          )}
        </div>
        {delivery.can_refresh_tracking && (
          <Button size="sm" variant="outline" onClick={refresh} disabled={refreshing}>
            {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Refresh
          </Button>
        )}
      </div>

      {events.length > 0 && (
        <ol className="mt-3 space-y-2 border-l-2 border-primary-100 pl-3.5">
          {events.map((event, index) => (
            <li key={`${event.label}-${event.at}-${index}`} className="relative text-xs">
              <span className={cn("absolute -left-[19px] top-1 size-2 rounded-full", index === 0 && !showAll ? "bg-primary" : "bg-primary-200")} />
              <p className={cn(index === 0 ? "font-semibold text-foreground" : "text-muted-foreground")}>{event.label}{event.location ? ` · ${event.location}` : ""}</p>
              {event.at && <p className="text-muted-foreground"><TimeAgo iso={event.at} /></p>}
            </li>
          ))}
        </ol>
      )}
      {shipment.events.length > 3 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 text-xs font-semibold text-primary hover:underline">
          {showAll ? "Show less" : `Show all ${shipment.events.length} updates`}
        </button>
      )}
      {shipment.synced_at && <p className="mt-2 text-[11px] text-muted-foreground">Last checked <TimeAgo iso={shipment.synced_at} /></p>}
    </div>
  );
}

/**
 * Opens the ALATPay popup for a fresh payment attempt. ALATPay's callback only tells us the
 * transaction id: the API confirms it with ALATPay before the order is marked paid.
 */
function AlatpayButton({ order, amount, onConfirming, onDone }: { order: ItemRequest; amount: number; onConfirming: (active: boolean) => void; onDone: () => void }) {
  const [opening, setOpening] = useState(false);
  const handled = useRef(false);

  async function pay() {
    setOpening(true);
    handled.current = false;
    try {
      const { data: checkout } = await api.post<{ data: AlatpayCheckout }>(`requests/${order.id}/delivery-payment/alatpay`);
      await loadAlatpay(checkout.script_url);

      const popup = window.Alatpay!.setup({
        apiKey: checkout.public_key,
        businessId: checkout.business_id,
        email: checkout.customer.email,
        phone: checkout.customer.phone,
        firstName: checkout.customer.first_name,
        lastName: checkout.customer.last_name,
        currency: checkout.currency,
        amount: checkout.amount,
        metadata: checkout.metadata,
        onTransaction: (response: unknown) => void verify(checkout.reference, response),
        onClose: () => setOpening(false),
      });
      popup.show();
    } catch (err) {
      toast.error(err instanceof ApiError || err instanceof Error ? err.message : "Couldn't open ALATPay. Please try again.");
      setOpening(false);
    }
  }

  async function verify(reference: string, response: unknown) {
    const transactionId = alatpayTransactionId(response);
    if (handled.current || !transactionId) return;
    handled.current = true;
    onConfirming(true);
    try {
      const result = await api.post<{ message: string; data: ItemRequest }>(`requests/${order.id}/delivery-payment/alatpay/verify`, { reference, transaction_id: transactionId });
      if (result.data.delivery?.payment.status === "paid") {
        toast.success(result.message);
        onConfirming(false);
      } else {
        toast.info(result.message);
      }
    } catch (err) {
      onConfirming(false);
      toast.error(err instanceof ApiError ? err.message : "We couldn't confirm your payment yet. This page will update once ALATPay confirms it.");
    } finally {
      setOpening(false);
      onDone();
    }
  }

  return (
    <Button size="sm" onClick={() => void pay()} disabled={opening}>
      {opening ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} Pay {naira(amount)} securely
    </Button>
  );
}

function MarkPaidDialog({ order, amount, onDone }: { order: ItemRequest; amount: number; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [payer, setPayer] = useState(order.recipient?.name ?? "");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (payer.trim().length < 3) {
      setError("Please enter the name on the account you paid from.");
      return;
    }
    setSaving(true);
    try {
      const response = await api.post<{ message: string }>(`requests/${order.id}/delivery-payment`, { payer_name: payer.trim(), reference: reference.trim() || null });
      toast.success(response.message);
      setOpen(false);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.field("payer_name") ?? err.message : "Could not send. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><Check className="size-4" /> I&apos;ve made the transfer</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tell us about your transfer</DialogTitle>
            <DialogDescription>We&apos;ll match your {naira(amount)} transfer for order {order.order_number} and confirm it by email — usually within a few working hours.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={`payer-${order.id}`}>Name on the account you paid from</Label>
              <Input id={`payer-${order.id}`} value={payer} onChange={(e) => { setPayer(e.target.value); setError(null); }} maxLength={120} autoComplete="name" className="h-12 text-base sm:text-sm" aria-invalid={!!error} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`ref-${order.id}`}>Transfer reference <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id={`ref-${order.id}`} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} placeholder="From your bank app or receipt" className="h-12 text-base sm:text-sm" />
            </div>
            {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Not yet</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Send</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CopyRow({ label, value, copy = false, copyValue, mono = false }: { label: string; value: string; copy?: boolean; copyValue?: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("flex items-center gap-1 text-right font-semibold", mono && "font-mono tracking-wide")}>
        {value}
        {copy && <CopyButton value={copyValue ?? value} label={`Copy ${label.toLowerCase()}`} />}
      </dd>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy — please copy it by hand.");
    }
  }

  return (
    <button type="button" onClick={copy} aria-label={label} className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-primary">
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function Notice({ tone, icon: Icon, children }: { tone: "info" | "warn" | "success"; icon: typeof Truck; children: React.ReactNode }) {
  return (
    <div className={cn(
      "flex gap-2 rounded-xl border px-3 py-2.5 text-xs",
      tone === "success" && "border-success/30 bg-success-soft/50 text-success",
      tone === "info" && "border-primary-200 bg-primary-50/60 text-primary-800",
      tone === "warn" && "border-brand-yellow-300 bg-highlight-soft text-highlight-soft-foreground",
    )}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
