"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, Banknote, Check, Copy, CreditCard, ShieldCheck, Truck, Zap } from "lucide-react";
import { toast } from "sonner";
import { Field, PageHeader, Panel, errorMessage, fieldErrors } from "@/components/admin/ui";
import { Input, Textarea } from "@/components/ui/form-fields";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/gapcastle";
import type { SiteInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

type Mode = "manual" | "automatic";
type PaymentInfo = { bank_name: string; account_name: string; account_number: string; instructions: string };
type GatewayKey = "alatpay" | "bank_transfer";
type AlatpayKeys = { business_id: string; public_key: string; secret_key: string; webhook_secret: string };
type Gateways = {
  default: GatewayKey;
  auto_book_courier: boolean;
  alatpay: { label: string; enabled: boolean; configured: boolean; business_id: string | null; public_key: string | null; secret_key: string | null; webhook_secret: string | null; webhook_url: string };
  bank_transfer: { label: string; enabled: boolean; configured: boolean };
};
type GatewayDraft = { default?: GatewayKey; auto_book_courier?: boolean; alatpay_enabled?: boolean; bank_transfer_enabled?: boolean; alatpay?: Partial<AlatpayKeys> };
type Settings = {
  listing_approval: Mode; monthly_claim_limit: number; pending_listings: number; updated_at: string | null; updated_by: string | null; site: SiteInfo;
  payment?: PaymentInfo & { ready: boolean };
  courier?: { provider: string; configured: boolean };
  gateways?: Gateways;
};

const ALATPAY_FIELDS: Array<{ key: keyof AlatpayKeys; label: string; secret?: boolean; hint: string }> = [
  { key: "business_id", label: "Business ID", hint: "ALATPay portal › Business › Business ID." },
  { key: "public_key", label: "Public key", hint: "Used by the payment popup in the browser." },
  { key: "secret_key", label: "Secret key", secret: true, hint: "Stays on the server — used to confirm every payment with ALATPay." },
  { key: "webhook_secret", label: "Webhook secret key", secret: true, hint: "From the ALATPay portal's webhook settings." },
];

const PAYMENT_FIELDS: Array<{ key: keyof PaymentInfo; label: string; placeholder?: string; hint?: string; numeric?: boolean }> = [
  { key: "bank_name", label: "Bank", placeholder: "e.g. GTBank" },
  { key: "account_number", label: "Account number", placeholder: "10 digits", numeric: true },
  { key: "account_name", label: "Account name", placeholder: "e.g. Gratis Castle Ltd", hint: "Exactly as the bank shows it, so receivers can check before sending." },
];

const CONTACT_FIELDS: Array<{ key: keyof SiteInfo; label: string; type?: string; placeholder?: string; hint?: string }> = [
  { key: "contact_email", label: "Contact email", type: "email", placeholder: "info@gapcastle.com", hint: "Shown on the site, and where contact-form messages are emailed." },
  { key: "contact_phone", label: "Phone number", type: "tel", placeholder: "+234 …" },
  { key: "whatsapp_number", label: "WhatsApp number", type: "tel", placeholder: "+234 803 123 4567", hint: "Leave blank to hide the WhatsApp link." },
  { key: "support_hours", label: "Support hours", placeholder: "Mon–Sat, 9am–5pm" },
  { key: "office_address", label: "Office address", placeholder: "Optional" },
];

const SOCIAL_FIELDS: Array<{ key: keyof SiteInfo; label: string }> = [
  { key: "social_facebook", label: "Facebook" },
  { key: "social_instagram", label: "Instagram" },
  { key: "social_x", label: "X (Twitter)" },
  { key: "social_linkedin", label: "LinkedIn" },
  { key: "social_tiktok", label: "TikTok" },
  { key: "social_youtube", label: "YouTube" },
];

const OPTIONS: Array<{ value: Mode; title: string; text: string; icon: typeof ShieldCheck; recommended?: boolean }> = [
  {
    value: "manual",
    title: "Manual approval",
    text: "New listings stay hidden until an admin or moderator reviews and approves them. Givers are told their listing is waiting for review.",
    icon: ShieldCheck,
    recommended: true,
  },
  {
    value: "automatic",
    title: "Automatic approval",
    text: "New listings are published straight away. Moderators can still pause or remove anything later from Listings.",
    icon: Zap,
  },
];

/** Admin › Settings. Listing approval defaults to manual; only administrators can change it. */
export function AdminSettingsPage() {
  const { user } = useSession();
  const isAdmin = !!user?.is_admin;
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<Mode | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [site, setSite] = useState<Partial<SiteInfo>>({});
  const [payment, setPayment] = useState<Partial<PaymentInfo>>({});
  const [gateways, setGateways] = useState<GatewayDraft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => api.get<{ data: Settings }>("admin/settings").then((response) => response.data),
  });

  const current = data?.listing_approval ?? "manual";
  const selected = choice ?? current;
  const currentLimit = String(data?.monthly_claim_limit ?? 3);
  const selectedLimit = limit ?? currentLimit;
  const limitValid = /^\d+$/.test(selectedLimit) && Number(selectedLimit) >= 1 && Number(selectedLimit) <= 50;
  const siteValue = (key: keyof SiteInfo) => site[key] ?? data?.site?.[key] ?? "";
  const siteDirty = Object.entries(site).some(([key, value]) => value !== (data?.site?.[key as keyof SiteInfo] ?? ""));
  const paymentValue = (key: keyof PaymentInfo) => payment[key] ?? data?.payment?.[key] ?? "";
  const paymentDirty = Object.entries(payment).some(([key, value]) => value !== (data?.payment?.[key as keyof PaymentInfo] ?? ""));
  const saved = data?.gateways;
  const defaultGateway = gateways.default ?? saved?.default ?? "alatpay";
  const alatpayOn = gateways.alatpay_enabled ?? saved?.alatpay.enabled ?? true;
  const bankOn = gateways.bank_transfer_enabled ?? saved?.bank_transfer.enabled ?? true;
  const autoBook = gateways.auto_book_courier ?? saved?.auto_book_courier ?? true;
  const alatpayValue = (key: keyof AlatpayKeys) => gateways.alatpay?.[key] ?? (key === "secret_key" || key === "webhook_secret" ? "" : saved?.alatpay[key] ?? "");
  const gatewaysDirty = Object.keys(gateways).length > 0;
  const dirty = selected !== current || selectedLimit !== currentLimit || siteDirty || paymentDirty || gatewaysDirty;

  async function save() {
    setSaving(true);
    try {
      const response = await api.put<{ data: Settings; message: string }>("admin/settings", {
        listing_approval: selected,
        monthly_claim_limit: Number(selectedLimit),
        ...(siteDirty ? { site } : {}),
        ...(paymentDirty ? { payment } : {}),
        ...(gatewaysDirty ? { gateways } : {}),
      });
      queryClient.setQueryData(["admin-settings"], response.data);
      setChoice(null);
      setLimit(null);
      setSite({});
      setPayment({});
      setGateways({});
      setErrors({});
      toast.success(response.message);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl pb-20">
      <PageHeader title="Settings" description="Control how the marketplace behaves. Changes apply immediately to everyone." />

      <Panel
        title="Listing approval"
        description="Decide whether new listings need a review before members can see them."
        actions={data?.updated_at ? <span className="text-xs text-muted-foreground">Changed {timeAgo(data.updated_at)}{data.updated_by ? ` by ${data.updated_by}` : ""}</span> : undefined}
      >
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((index) => <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />)}</div>
        ) : (
          <div role="radiogroup" aria-label="Listing approval" className="grid gap-3 sm:grid-cols-2">
            {OPTIONS.map((option) => {
              const active = selected === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!isAdmin}
                  onClick={() => setChoice(option.value)}
                  className={cn(
                    "relative flex flex-col gap-3 rounded-2xl border-2 p-5 text-left transition-colors disabled:cursor-not-allowed",
                    active ? "border-primary bg-primary-50/60" : "border-border hover:border-primary-200",
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className={cn("flex size-10 items-center justify-center rounded-xl", active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                      <option.icon className="size-5" />
                    </span>
                    <span className={cn("flex size-6 items-center justify-center rounded-full border-2", active ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                      {active && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                  </div>
                  <span>
                    <span className="flex flex-wrap items-center gap-2 font-bold">
                      {option.title}
                      {option.recommended && <span className="rounded-full bg-highlight-soft px-2 py-0.5 text-[11px] font-bold text-highlight-soft-foreground">Default · recommended</span>}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{option.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {data && data.pending_listings > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-highlight-soft px-4 py-3 text-sm text-highlight-soft-foreground">
            <span><strong>{data.pending_listings}</strong> listing{data.pending_listings === 1 ? " is" : "s are"} waiting for review. Switching to automatic won&apos;t publish them — approve them from the queue.</span>
            <Link href="/admin/listings?moderation=pending" className="inline-flex items-center gap-1 font-semibold">Review queue <ArrowRight className="size-4" /></Link>
          </div>
        )}

        <p className="mt-4 text-xs text-muted-foreground">Listings created by admins and moderators are always published straight away.</p>
      </Panel>

      <Panel className="mt-5" title="Monthly claim limit" description="How many free items each member can check out per calendar month. Cancelled orders don't count.">
        <div className="flex flex-wrap items-end gap-4">
          <label className="space-y-1.5">
            <span className="text-sm font-medium">Items per member, per month</span>
            <Input type="number" inputMode="numeric" min={1} max={50} value={selectedLimit} onChange={(event) => setLimit(event.target.value)} disabled={!isAdmin || isLoading} className="w-32" aria-invalid={!limitValid} />
          </label>
          <p className="max-w-md pb-2 text-sm text-muted-foreground">The terms of service say <strong className="text-foreground">3 items per month</strong>. If you change this, update the terms too.</p>
        </div>
        {!limitValid && <p className="mt-2 text-xs font-medium text-destructive">Choose a whole number from 1 to 50.</p>}
      </Panel>

      <Panel
        className="mt-5"
        title="Payment gateways"
        description="How receivers pay delivery fees. ALATPay payments are confirmed automatically and the courier is booked without anyone stepping in; bank transfers wait for staff to confirm them."
      >
        <fieldset disabled={!isAdmin || isLoading} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              { key: "alatpay" as const, on: alatpayOn, title: saved?.alatpay.label ?? "ALATPay (Wema Bank)", text: "Card, bank transfer, USSD and ALAT. Confirmed instantly.", icon: CreditCard, ready: saved?.alatpay.configured, toggle: (on: boolean) => setGateways((draft) => ({ ...draft, alatpay_enabled: on })) },
              { key: "bank_transfer" as const, on: bankOn, title: "Bank transfer", text: "Manual transfer to the account below. Staff confirm each one.", icon: Banknote, ready: saved?.bank_transfer.configured, toggle: (on: boolean) => setGateways((draft) => ({ ...draft, bank_transfer_enabled: on })) },
            ]).map((gateway) => (
              <div key={gateway.key} className={cn("rounded-2xl border-2 p-4", gateway.on ? "border-primary-200 bg-primary-50/40" : "border-border")}>
                <div className="flex items-start justify-between gap-3">
                  <span className="flex items-center gap-2 font-bold"><gateway.icon className="size-4 text-primary" /> {gateway.title}</span>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={gateway.on} onChange={(event) => gateway.toggle(event.target.checked)} />
                    {gateway.on ? "On" : "Off"}
                  </label>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{gateway.text}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", gateway.ready ? "bg-success-soft text-success" : "bg-highlight-soft text-highlight-soft-foreground")}>
                    {gateway.ready ? "Set up" : gateway.key === "alatpay" ? "Keys missing" : "Bank details missing"}
                  </span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                    <input type="radio" name="default-gateway" className="size-3.5 accent-[var(--color-primary)]" checked={defaultGateway === gateway.key} onChange={() => setGateways((draft) => ({ ...draft, default: gateway.key }))} />
                    Default
                  </label>
                </div>
              </div>
            ))}
          </div>
          {errors["gateways.default"] && <p className="text-xs font-medium text-destructive">{errors["gateways.default"]}</p>}

          <div className="grid gap-4 sm:grid-cols-2">
            {ALATPAY_FIELDS.map((field) => (
              <Field
                key={field.key}
                label={`ALATPay ${field.label.replace(/^(Public|Secret|Webhook)/, (word) => word.toLowerCase())}`}
                hint={field.secret && saved?.alatpay[field.key] ? `Saved (${saved.alatpay[field.key]}). Leave blank to keep it. ${field.hint}` : field.hint}
                error={errors[`gateways.alatpay.${field.key}`]}
              >
                <Input
                  type={field.secret ? "password" : "text"}
                  autoComplete="off"
                  spellCheck={false}
                  value={alatpayValue(field.key)}
                  onChange={(event) => setGateways((draft) => ({ ...draft, alatpay: { ...draft.alatpay, [field.key]: event.target.value } }))}
                  placeholder={field.secret ? (saved?.alatpay[field.key] ? "•••••••• (unchanged)" : "Paste the key") : undefined}
                  className="font-mono text-xs"
                  maxLength={160}
                />
              </Field>
            ))}
          </div>

          {saved?.alatpay.webhook_url && (
            <div className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
              <p className="font-semibold">ALATPay webhook URL</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Add this in the ALATPay portal so payments are confirmed even if the receiver closes the page.</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-card px-2.5 py-1.5 font-mono text-xs">{saved.alatpay.webhook_url}</code>
                <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(saved.alatpay.webhook_url).then(() => toast.success("Webhook URL copied"), () => toast.error("Couldn't copy — select it and copy by hand."))}>
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-4 py-3">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-primary)]" checked={autoBook} onChange={(event) => setGateways((draft) => ({ ...draft, auto_book_courier: event.target.checked }))} />
            <span className="text-sm">
              <span className="flex items-center gap-1.5 font-semibold"><Truck className="size-4 text-primary" /> Book the courier automatically</span>
              <span className="mt-0.5 block text-muted-foreground">As soon as a delivery fee is paid and the item is ready (at the hub, or with the giver for courier collection), book Redspeed without waiting for staff. Turn off to book every courier by hand.</span>
            </span>
          </label>
        </fieldset>
      </Panel>

      <Panel
        className="mt-5"
        title="Bank transfer details"
        description="Receivers who pay by bank transfer send the courier fee to this account. Staff then confirm each transfer in Orders."
        actions={data?.courier && (
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", data.courier.configured ? "bg-primary-50 text-primary" : "bg-highlight-soft text-highlight-soft-foreground")}>
            {data.courier.provider} {data.courier.configured ? "connected" : "not connected"}
          </span>
        )}
      >
        {data?.payment && !data.payment.ready && (
          <p className="mb-4 rounded-xl bg-highlight-soft px-4 py-3 text-sm text-highlight-soft-foreground">
            Add the bank, account number and account name. Until then bank transfer isn&apos;t offered to receivers.
          </p>
        )}
        <fieldset disabled={!isAdmin || isLoading} className="grid gap-4 sm:grid-cols-2">
          {PAYMENT_FIELDS.map((field) => (
            <Field key={field.key} label={field.label} hint={field.hint} error={errors[`payment.${field.key}`]} className={field.key === "account_name" ? "sm:col-span-2" : undefined}>
              <Input
                value={paymentValue(field.key)}
                onChange={(event) => setPayment((draft) => ({ ...draft, [field.key]: field.numeric ? event.target.value.replace(/\D/g, "").slice(0, 10) : event.target.value }))}
                inputMode={field.numeric ? "numeric" : undefined}
                placeholder={field.placeholder}
                maxLength={field.numeric ? 10 : 160}
              />
            </Field>
          ))}
          <Field label="Note for receivers (optional)" hint="Shown under the bank details, e.g. what to put as the transfer narration." error={errors["payment.instructions"]} className="sm:col-span-2">
            <Textarea value={paymentValue("instructions")} onChange={(event) => setPayment((draft) => ({ ...draft, instructions: event.target.value }))} rows={2} maxLength={400} />
          </Field>
        </fieldset>
      </Panel>

      <Panel className="mt-5" title="Contact details" description="Shown in the site footer and on the Contact page.">
        <fieldset disabled={!isAdmin || isLoading} className="grid gap-4 sm:grid-cols-2">
          {CONTACT_FIELDS.map((field) => (
            <Field key={field.key} label={field.label} hint={field.hint} error={errors[`site.${field.key}`]} className={field.key === "office_address" ? "sm:col-span-2" : undefined}>
              <Input type={field.type ?? "text"} value={siteValue(field.key)} onChange={(event) => setSite((draft) => ({ ...draft, [field.key]: event.target.value }))} placeholder={field.placeholder} maxLength={255} />
            </Field>
          ))}
          <Field label="Footer description" hint="The short paragraph under the logo in the footer." error={errors["site.footer_about"]} className="sm:col-span-2">
            <Textarea value={siteValue("footer_about")} onChange={(event) => setSite((draft) => ({ ...draft, footer_about: event.target.value }))} rows={2} maxLength={400} />
          </Field>
        </fieldset>
      </Panel>

      <Panel className="mt-5" title="Social profiles" description="Full https:// links. Leave a field blank to hide that network from the footer.">
        <fieldset disabled={!isAdmin || isLoading} className="grid gap-4 sm:grid-cols-2">
          {SOCIAL_FIELDS.map((field) => (
            <Field key={field.key} label={field.label} error={errors[`site.${field.key}`]}>
              <Input type="url" value={siteValue(field.key)} onChange={(event) => setSite((draft) => ({ ...draft, [field.key]: event.target.value }))} placeholder="https://" maxLength={255} />
            </Field>
          ))}
        </fieldset>
      </Panel>

      <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {isAdmin ? (
          <div className="flex gap-2">
            {dirty && <Button variant="ghost" onClick={() => { setChoice(null); setLimit(null); setSite({}); setPayment({}); setGateways({}); setErrors({}); }} disabled={saving}>Cancel</Button>}
            <Button onClick={() => void save()} disabled={!dirty || saving || !limitValid}>{saving ? "Saving…" : "Save changes"}</Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Only administrators can change settings.</p>
        )}
      </div>
    </div>
  );
}
