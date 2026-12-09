"use client";

import { useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, ChevronDown, Loader2, RefreshCw, Send, Truck, Wallet, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Field, Pill, errorMessage } from "@/components/admin/ui";
import { AreaPicker, useDeliveryAreas } from "@/components/delivery/area-picker";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form-fields";
import { api } from "@/lib/api";
import { PACKAGE_SIZES, naira } from "@/lib/delivery";
import { timeAgo } from "@/lib/gapcastle";
import type { DeliveryArea, DeliveryPaymentStatus, PackageSize, ShipmentEvent } from "@/lib/types";

/** Courier details of an order as Admin › Orders receives them. */
export type AdminDelivery = {
  area: string | null;
  city_code: string | null;
  town_id: number | null;
  ships_from: "hub" | "giver";
  origin_hub: string | null;
  giver_courier_area: string | null;
  package_size: PackageSize;
  package_size_label: string;
  quote: { fee: number | null; vat: number | null; total: number; source: "redspeed" | "manual"; quoted_at: string | null } | null;
  payment: {
    status: DeliveryPaymentStatus; label: string; payer: string | null; claimed_at: string | null; confirmed_at: string | null; note: string | null;
    /** How the fee was paid, and whether it was confirmed automatically (ALATPay) rather than by staff. */
    gateway?: "alatpay" | "bank_transfer" | null; gateway_label?: string | null; automatic?: boolean;
  };
  shipment: { booked: boolean; waybill: string | null; booked_at: string | null; status: string | null; status_code: number | null; events: ShipmentEvent[]; synced_at: string | null; delivered_at: string | null };
  can_book: boolean;
  book_blocker: string | null;
};

type CourierAction = "confirm_payment" | "reject_payment" | "requote" | "book_courier" | "cancel_shipment" | "sync_tracking" | "delivery_fee";

const PAYMENT_TONE: Record<DeliveryPaymentStatus, "yellow" | "blue" | "green"> = { unpaid: "yellow", claimed: "blue", paid: "green" };

/**
 * Staff side of courier delivery, in three steps: price (Redspeed quote, re-price after
 * fixing the size or area, or a manual fee as a fallback), payment (ALATPay payments are
 * confirmed automatically; staff confirm or reject bank transfers), and courier (booked
 * automatically once paid and ready; staff can book, track or cancel by hand).
 */
export function CourierPanel<T>({ orderId, delivery, inProgress, receiverStateId, giverStateId, onSaved }: {
  orderId: number;
  delivery: AdminDelivery;
  inProgress: boolean;
  receiverStateId: number | null;
  giverStateId: number | null;
  onSaved: (order: T) => void;
}) {
  const [busy, setBusy] = useState<CourierAction | null>(null);
  const [size, setSize] = useState<PackageSize>(delivery.package_size);
  const [receiverArea, setReceiverArea] = useState<DeliveryArea | null>(null);
  const [giverArea, setGiverArea] = useState<DeliveryArea | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualFee, setManualFee] = useState("");
  const [manualNote, setManualNote] = useState("");

  const needsReceiverArea = !delivery.town_id;
  const needsGiverArea = delivery.ships_from === "giver" && !delivery.giver_courier_area && !delivery.shipment.booked;
  const receiverAreas = useDeliveryAreas(inProgress && (needsReceiverArea || delivery.payment.status !== "paid") ? receiverStateId : null);
  const giverAreas = useDeliveryAreas(inProgress && needsGiverArea ? giverStateId : null);
  const { payment, shipment, quote } = delivery;
  const paid = payment.status === "paid";

  async function run(action: CourierAction, body: Record<string, unknown> = {}, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(action);
    try {
      const response = await api.patch<{ data: T; message: string }>(`admin/requests/${orderId}`, { action, ...body });
      toast.success(response.message);
      setRejecting(false);
      setRejectNote("");
      setManualOpen(false);
      onSaved(response.data);
    } catch (err) {
      toast.error(errorMessage(err, "Could not update the order"));
    } finally {
      setBusy(null);
    }
  }

  const spinner = (action: CourierAction) => (busy === action ? <Loader2 className="size-4 animate-spin" /> : null);

  return (
    <div className="space-y-3 rounded-2xl border border-brand-yellow-300 bg-highlight-soft/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Truck className="size-4 text-primary" /> Courier delivery · Redspeed</p>
          <p className="text-xs text-muted-foreground">
            To {delivery.area ?? "area not set"} · {delivery.package_size_label} · ships from {delivery.ships_from === "giver" ? `the giver${delivery.giver_courier_area ? ` (${delivery.giver_courier_area})` : ""}` : delivery.origin_hub ?? "the hub"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold">{quote ? naira(quote.total) : "Not priced"}</p>
          {quote && (
            <p className="text-[11px] text-muted-foreground">
              {quote.source === "redspeed" && quote.fee !== null ? `${naira(quote.fee)} + ${naira(quote.vat)} VAT` : "Set manually"}
              {quote.quoted_at ? ` · ${timeAgo(quote.quoted_at)}` : ""}
            </p>
          )}
        </div>
      </div>

      {/* 1. Price */}
      {inProgress && !paid && (
        <Step number={1} title="Price">
          {needsReceiverArea && (
            <Field label="Receiver's delivery area" hint="The receiver typed their city because areas couldn't load at checkout.">
              <AreaPicker id={`receiver-area-${orderId}`} areas={receiverAreas.areas} loading={receiverAreas.loading} value={receiverArea} onChange={setReceiverArea} />
            </Field>
          )}
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="Packed size (sets the weight)">
              <Select value={size} onChange={(event) => setSize(event.target.value as PackageSize)}>
                {PACKAGE_SIZES.map((item) => <option key={item.value} value={item.value}>{item.label} — {item.weight}</option>)}
              </Select>
            </Field>
            <Button
              variant="outline"
              disabled={!!busy || (needsReceiverArea && !receiverArea)}
              onClick={() => run("requote", {
                package_size: size,
                ...(receiverArea ? { delivery_city_code: receiverArea.city_code, delivery_town_id: receiverArea.id } : {}),
              })}
            >
              {spinner("requote") ?? <RefreshCw className="size-4" />} {quote ? "Re-price" : "Get Redspeed price"}
            </Button>
          </div>
          <button type="button" onClick={() => setManualOpen(!manualOpen)} className="flex items-center gap-1 text-xs font-semibold text-primary">
            <ChevronDown className={`size-3.5 transition ${manualOpen ? "rotate-180" : ""}`} /> Set the fee manually instead
          </button>
          {manualOpen && (
            <div className="grid gap-2 sm:grid-cols-[140px_1fr_auto] sm:items-end">
              <Field label="Amount (₦)">
                <Input type="number" inputMode="decimal" min={0} step="50" value={manualFee} onChange={(event) => setManualFee(event.target.value)} placeholder="e.g. 3500" />
              </Field>
              <Field label="Note to the receiver (optional)">
                <Input value={manualNote} onChange={(event) => setManualNote(event.target.value)} maxLength={500} placeholder="Why this amount" />
              </Field>
              <Button
                disabled={!!busy || manualFee.trim() === "" || Number(manualFee) < 0}
                onClick={() => run("delivery_fee", { delivery_fee: Number(manualFee), note: manualNote.trim() || null })}
              >
                {spinner("delivery_fee")} Save fee
              </Button>
            </div>
          )}
        </Step>
      )}

      {/* 2. Payment */}
      <Step number={2} title="Payment" aside={<Pill tone={PAYMENT_TONE[payment.status]}>{payment.label}</Pill>}>
        {payment.status === "claimed" && (
          <p className="text-sm">
            Receiver says they transferred <strong>{quote ? naira(quote.total) : "the fee"}</strong>
            {payment.payer ? <> from <strong>{payment.payer}</strong></> : null}
            {payment.claimed_at ? ` · ${timeAgo(payment.claimed_at)}` : ""}. Check the bank account for narration <strong>order number</strong>.
          </p>
        )}
        {payment.status === "unpaid" && <p className="text-xs text-muted-foreground">{quote ? "Waiting for the receiver to pay online with ALATPay (confirmed automatically) or by bank transfer. You can confirm a transfer here if it has already arrived." : "Price the delivery first."}</p>}
        {paid && (
          <p className="flex items-center gap-1.5 text-sm text-success">
            <CheckCircle2 className="size-4" />
            {payment.automatic ? "Confirmed automatically" : "Confirmed"} {payment.confirmed_at ? timeAgo(payment.confirmed_at) : ""}
            {payment.gateway_label ? ` · ${payment.gateway_label}` : ""}{payment.payer ? ` · ${payment.payer}` : ""}
          </p>
        )}
        {payment.note && !paid && <p className="flex gap-1.5 text-xs text-destructive"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> Last note to receiver: {payment.note}</p>}

        {inProgress && !paid && quote && (
          rejecting ? (
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
              <Field label="Tell the receiver what's wrong">
                <Input value={rejectNote} onChange={(event) => setRejectNote(event.target.value)} maxLength={500} placeholder="e.g. No transfer from this name yet — please check the amount" autoFocus />
              </Field>
              <Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button>
              <Button variant="destructive" disabled={!!busy || rejectNote.trim().length < 5} onClick={() => run("reject_payment", { note: rejectNote.trim() })}>
                {spinner("reject_payment")} Send
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button disabled={!!busy} onClick={() => run("confirm_payment", {}, `Confirm that ${naira(quote.total)} has arrived in the Gratis Castle account?`)}>
                {spinner("confirm_payment") ?? <Wallet className="size-4" />} Confirm payment received
              </Button>
              {payment.status === "claimed" && (
                <Button variant="outline" disabled={!!busy} onClick={() => setRejecting(true)}>
                  <XCircle className="size-4" /> Not received
                </Button>
              )}
            </div>
          )
        )}
      </Step>

      {/* 3. Courier */}
      <Step number={3} title="Courier" aside={shipment.status ? <Pill tone={shipment.delivered_at ? "green" : shipment.booked ? "blue" : "gray"}>{shipment.status}</Pill> : null}>
        {shipment.booked ? (
          <>
            <p className="text-sm">Waybill <span className="font-mono font-bold">{shipment.waybill}</span>{shipment.booked_at ? ` · booked ${timeAgo(shipment.booked_at)}` : ""}</p>
            {shipment.events.length > 0 && (
              <ol className="space-y-1 border-l-2 border-primary-100 pl-3 text-xs">
                {shipment.events.slice(0, 6).map((event, index) => (
                  <li key={`${event.label}-${index}`} className={index === 0 ? "font-semibold" : "text-muted-foreground"}>
                    {event.label}{event.location ? ` · ${event.location}` : ""}{event.at ? ` · ${timeAgo(event.at)}` : ""}
                  </li>
                ))}
              </ol>
            )}
            {inProgress && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run("sync_tracking")}>{spinner("sync_tracking") ?? <RefreshCw className="size-4" />} Refresh tracking</Button>
                {!shipment.delivered_at && (
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={!!busy} onClick={() => run("cancel_shipment", {}, `Cancel Redspeed waybill ${shipment.waybill}? You can book again afterwards.`)}>
                    {spinner("cancel_shipment") ?? <Ban className="size-4" />} Cancel booking
                  </Button>
                )}
                {shipment.synced_at && <span className="text-xs text-muted-foreground">Checked {timeAgo(shipment.synced_at)}</span>}
              </div>
            )}
          </>
        ) : inProgress ? (
          <>
            {needsGiverArea && (
              <Field label="Courier area of the giver's pickup address" hint="Needed once — it is saved on the listing.">
                <AreaPicker id={`giver-area-${orderId}`} areas={giverAreas.areas} loading={giverAreas.loading} value={giverArea} onChange={setGiverArea} />
              </Field>
            )}
            {delivery.book_blocker && <p className="text-xs text-muted-foreground">{delivery.book_blocker}</p>}
            <Button
              disabled={!!busy || !delivery.can_book || (needsGiverArea && !giverArea)}
              onClick={() => run("book_courier", giverArea ? { origin_city_code: giverArea.city_code, origin_town_id: giverArea.id } : {}, "Book a Redspeed courier for this order? Redspeed will bill the Gratis Castle account.")}
            >
              {spinner("book_courier") ?? <Send className="size-4" />} Book Redspeed courier
            </Button>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">No courier was booked.</p>
        )}
      </Step>
    </div>
  );
}

function Step({ number, title, aside, children }: { number: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-5 items-center justify-center rounded-full bg-primary-50 text-[11px] font-extrabold text-primary">{number}</span> {title}
        </p>
        {aside}
      </div>
      {children}
    </section>
  );
}
