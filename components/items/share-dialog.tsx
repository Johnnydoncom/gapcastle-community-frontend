"use client";

import Image from "next/image";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRef, useState, type ReactNode } from "react";
import { Check, Copy, Mail, MapPin, MessageSquareText, MoreHorizontal, Package, X } from "lucide-react";
import { toast } from "sonner";
import { BRAND_ICONS, BrandMark, type BrandName } from "@/components/items/brand-icons";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Site-relative path of the item, e.g. /items/study-desk. */
  path: string;
  title: string;
  place?: string;
  image?: string | null;
};

/**
 * "Share this item": a bottom sheet on phones and a dialog on larger screens, with
 * one-tap links for the major platforms, the device's own share sheet (for apps
 * such as Instagram or TikTok that have no web share link) and a copy-link field.
 */
export function ShareDialog({ open, onOpenChange, ...item }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl border-t border-border bg-card px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5 shadow-lift outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
            "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border sm:p-6",
            "sm:data-[state=open]:slide-in-from-bottom-4 sm:data-[state=closed]:slide-out-to-bottom-4 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:zoom-out-95",
          )}
        >
          {/* Grab handle (phones) */}
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/25 sm:hidden" aria-hidden="true" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-extrabold tracking-tight">Share this item</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-0.5 text-sm text-muted-foreground">
                Know someone who could use it? It&apos;s free.
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="-mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-5" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>

          {/* Rendered only while open, so browser-only checks below never run on the server. */}
          <ShareBody {...item} onDone={() => onOpenChange(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ShareBody({ path, title, place, image, onDone }: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const url = `${window.location.origin}${path}`;
  const headline = `Free on Gratis Castle: ${title}${place ? ` (${place})` : ""}`;
  const message = `${headline}\n${url}`;
  const canNativeShare = typeof navigator.share === "function";
  const isTouch = window.matchMedia("(pointer: coarse)").matches;

  const e = encodeURIComponent;
  const platforms: { name: BrandName; label: string; href: string }[] = [
    { name: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${e(message)}` },
    { name: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { name: "x", label: "X", href: `https://x.com/intent/tweet?text=${e(headline)}&url=${e(url)}` },
    { name: "telegram", label: "Telegram", href: `https://t.me/share/url?url=${e(url)}&text=${e(headline)}` },
    { name: "threads", label: "Threads", href: `https://www.threads.net/intent/post?text=${e(message)}` },
    { name: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}` },
    { name: "pinterest", label: "Pinterest", href: `https://www.pinterest.com/pin/create/button/?url=${e(url)}&description=${e(headline)}${image ? `&media=${e(image)}` : ""}` },
    { name: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?url=${e(url)}&title=${e(headline)}` },
  ];

  async function copyLink() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // Clipboard API blocked (permissions, older browsers): copy from the selected field instead.
      inputRef.current?.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      inputRef.current?.select();
      toast.info("The link is selected — copy it with Ctrl+C, or press and hold on a phone.");
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: headline, text: headline, url });
      onDone();
    } catch (error) {
      // Closing the device share sheet is not an error.
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Your device couldn't open its share menu. Pick an app above or copy the link.");
    }
  }

  return (
    <>
      {/* What is being shared */}
      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-muted/40 p-2.5">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
          {image ? (
            <Image src={image} alt="" fill sizes="64px" className="object-cover" />
          ) : (
            <Package className="absolute inset-0 m-auto size-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-bold leading-snug">{title}</p>
          <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full bg-primary-50 px-2 py-0.5 font-bold text-primary">Free</span>
            {place && <span className="inline-flex min-w-0 items-center gap-1 truncate"><MapPin className="size-3 shrink-0" /> {place}</span>}
          </p>
        </div>
      </div>

      {/* Apps */}
      <ul className="mt-5 grid grid-cols-4 gap-x-2 gap-y-4" aria-label="Share to">
        {platforms.map((platform) => (
          <li key={platform.name}>
            <ShareTile
              href={platform.href}
              label={platform.label}
              onClick={onDone}
              icon={
                <span className="flex size-12 items-center justify-center rounded-full text-white ring-1 ring-inset ring-white/10" style={{ backgroundColor: BRAND_ICONS[platform.name].hex }}>
                  <BrandMark name={platform.name} className="size-[22px]" />
                </span>
              }
            />
          </li>
        ))}
        <li>
          <ShareTile
            href={`mailto:?subject=${e(headline)}&body=${e(`I thought you might like this. It's free on Gratis Castle:\n\n${title}${place ? ` (${place})` : ""}\n${url}`)}`}
            label="Email"
            onClick={onDone}
            sameTab
            icon={<NeutralIcon><Mail className="size-[22px]" /></NeutralIcon>}
          />
        </li>
        {isTouch && (
          <li>
            <ShareTile href={`sms:?&body=${e(message)}`} label="Text" onClick={onDone} sameTab icon={<NeutralIcon><MessageSquareText className="size-[22px]" /></NeutralIcon>} />
          </li>
        )}
        {canNativeShare && (
          <li>
            <ShareTile label="More apps" onClick={nativeShare} icon={<NeutralIcon><MoreHorizontal className="size-[22px]" /></NeutralIcon>} />
          </li>
        )}
      </ul>

      {/* Link */}
      <div className="mt-5">
        <label htmlFor="share-link" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Item link</label>
        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-background p-1.5 pl-3 focus-within:border-primary">
          <input
            ref={inputRef}
            id="share-link"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
          />
          <button
            type="button"
            onClick={copyLink}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition-colors",
              copied ? "bg-success-soft text-success" : "bg-primary text-primary-foreground hover:bg-primary-700",
            )}
          >
            {copied ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy</>}
          </button>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Items on Gratis Castle are always free. Never pay anyone for one.
      </p>
    </>
  );
}

function NeutralIcon({ children }: { children: ReactNode }) {
  return <span className="flex size-12 items-center justify-center rounded-full bg-muted text-foreground">{children}</span>;
}

const tileClass =
  "group flex w-full flex-col items-center gap-1.5 rounded-xl py-1 text-center text-xs font-medium text-foreground/80 outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-ring";

/** One app in the grid: a link that opens the platform (new tab), or a button. */
function ShareTile({ href, label, icon, onClick, sameTab = false }: { href?: string; label: string; icon: ReactNode; onClick: () => void; sameTab?: boolean }) {
  const content = (
    <>
      <span className="transition-transform group-hover:-translate-y-0.5">{icon}</span>
      <span className="w-full truncate">{label}</span>
    </>
  );

  if (!href) {
    return <button type="button" onClick={onClick} className={tileClass}>{content}</button>;
  }

  return (
    <a
      href={href}
      onClick={onClick}
      className={tileClass}
      {...(sameTab ? {} : { target: "_blank", rel: "noopener noreferrer" })}
    >
      {content}
    </a>
  );
}
