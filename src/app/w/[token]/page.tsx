"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Banknote, CalendarHeart, CheckCircle2, ExternalLink, Gift, Lock, MapPin, Sparkles } from "lucide-react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { useToast } from "@/shared/ui/overlay";
import { useSession } from "@/shared/lib/session";
import { date } from "@/shared/lib/format";
import { Badge, Button, ButtonLink, cx, EmptyState, ErrorState, Notice, PageSkeleton, ProductArt } from "@/shared/ui/primitives";
import { SendCashModal, SourceWishModal, type SharedWish } from "@/components/wish-actions";
import { giftedTimes } from "@/components/wishlist-tile";

type Shared = {
  id: string; title: string; description: string; occasion: string; eventDate: string; visibility: string; token: string; currency?: string;
  owner: { firstName: string; city: string };
  items: SharedWish[];
  /** Open; Fulfilled (every wish gifted, others can still give); Closed by VeilWish (no more gifts). */
  state: "Open" | "Fulfilled" | "Closed";
  closed: boolean;
  /** Thanks / NoLongerNeeded when the owner closed it (note = their message, if they shared it), Staff when VeilWish did. */
  closure: { at: string; kind: "Thanks" | "NoLongerNeeded" | "Staff"; note: string | null } | null;
  /** Gifts from this list are delivered by VeilWish via its hub. */
  viaHub?: boolean;
  gifts: number;
  gifters: number;
  /** Times each wish has been gifted, by item id. */
  giftCounts: Record<string, number>;
  isBirthday?: boolean;
  /** Blacklisted by VeilWish (the list or its owner): it can be seen but not gifted from. */
  blacklisted?: boolean;
  blockedReason?: string | null;
  /** Why you can't gift anything yet (no date of birth on your account), or null. */
  senderBlocked?: string | null;
  senderBlacklisted?: boolean;
};

/** "Gifted" the first time, "Gifted ×N" when several people have given it. */
const giftedLabel = (times: number) => (times > 1 ? `Gifted ×${times}` : "Gifted");

/** A wish somebody can still act on: not fulfilled, not someone else's, and not one this sender has already completed. */
const stillOpen = (i: SharedWish) => !i.fulfilled && i.claim?.state !== "Fulfilled" && (i.claim?.mine ? i.claim.status === "Claimed" : i.claim?.state !== "Taken");

export default function SharedWishlistPage() {
  const { token } = useParams<{ token: string }>();
  const { data, error, loading, reload } = useApi<Shared>(`/sender/wishlists/shared/${token}`);
  const { currency, fmtWish } = useSession();
  const [sourcing, setSourcing] = useState<SharedWish | null>(null);
  const [cash, setCash] = useState<SharedWish | "any" | null>(null);
  const toast = useToast();
  const claim = useMutation((itemId: string, action: "complete" | "release" | "partial") => api(`/sender/wishlists/shared/${token}/items/${itemId}/${action}`, { method: "POST" }));
  if (loading) return <PageSkeleton />;
  if (error?.status === 404)
    return <EmptyState icon={Lock} title="This wishlist isn't available" description="The link may have been changed by its owner, or the list is now private. Ask them for a fresh link." action={<ButtonLink href="/wishlists">Back to wishlists</ButtonLink>} />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <header className="mb-8 flex flex-col items-start gap-5 md:flex-row md:items-center">
        <span className="grid size-20 place-items-center rounded-full bg-gradient-to-br from-plum-600 to-plum-900 font-display text-3xl font-semibold text-gold-300" aria-hidden>
          {data.owner.firstName[0]}
        </span>
        <div>
          <h1 className="font-display text-4xl font-semibold text-plum-900">{data.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
            <span>by {data.owner.firstName}</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> {data.owner.city}
            </span>
            {data.eventDate && (
              <span className="inline-flex items-center gap-1 font-semibold text-gold-700">
                <CalendarHeart className="size-3.5" aria-hidden /> {data.occasion} · {date(data.eventDate)}
              </span>
            )}
          </p>
          {data.description && <p className="mt-2 max-w-2xl text-[15px] text-ink-700">{data.description}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {data.state === "Fulfilled" && <Badge tone="success" icon={CheckCircle2}>Fulfilled</Badge>}
            {data.state === "Closed" && <Badge tone="neutral" icon={Lock}>Closed</Badge>}
            {data.gifts > 0 && <Badge tone="plum">{giftedTimes(data.gifts)}</Badge>}
            {data.gifters > 1 && <Badge tone="gold">Multiple gifters</Badge>}
            {data.viaHub && <Badge tone="info">To be delivered by a VeilWish agent</Badge>}
            {data.isBirthday && <Badge tone="gold" icon={CalendarHeart}>Birthday wishlist</Badge>}
          </div>
        </div>
      </header>
      {data.closed &&
        (data.closure && data.closure.kind !== "Staff" ? (
          <Notice className="mb-6" tone={data.closure.kind === "Thanks" ? "success" : "info"} title={data.closure.kind === "Thanks" ? `${data.owner.firstName} has closed this list to say thank you` : `${data.owner.firstName} doesn't need gifts from this list any more`}>
            {data.closure.note && <span className="block font-display text-base italic">“{data.closure.note}”</span>}
            <span className="mt-1 block text-xs">It can&apos;t receive more gifts, but you can still look through it.</span>
          </Notice>
        ) : (
          <Notice className="mb-6" tone="info" title="This wishlist is closed">
            VeilWish has closed {data.owner.firstName}&apos;s list, so it can&apos;t receive more gifts. You can still look through it.
          </Notice>
        ))}
      {data.blacklisted && (
        <Notice className="mb-6" tone="danger" title="Gifting is paused on this list">
          {data.blockedReason ?? "This wishlist isn't available for gifting."} You can still look through it.
        </Notice>
      )}
      {data.senderBlocked && !data.blacklisted && !data.closed && (
        <Notice className="mb-6" tone="warning" title={data.senderBlacklisted ? "You can't send gifts right now" : "Add your date of birth to gift"}>{data.senderBlocked}</Notice>
      )}
      {data.state === "Fulfilled" && (
        <Notice className="mb-6" tone="success" title={`Every wish on ${data.owner.firstName}'s list has been gifted`}>
          Each wish is fulfilled by one person, so there&apos;s nothing left to send.
        </Notice>
      )}
      {claim.error && <Notice className="mb-6" tone="danger">{claim.error.message}</Notice>}
      <p className="mb-6 flex items-center gap-2 rounded-xl bg-plum-50 px-4 py-2.5 text-[13px] text-plum-800">
        <Lock className="size-4 shrink-0" aria-hidden /> {data.owner.firstName}&apos;s address stays private. We deliver to it for you — you&apos;ll only see the city.
      </p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
        {data.items.map((it, index) => {
          const p = it.product;
          // Gifted wishes stay open to more gifters until the list is closed.
          const times = Math.max(data.giftCounts[it.id] ?? 0, it.fulfilled ? 1 : 0);
          // One sender per wish: a wish someone else is fulfilling (or that's done) can't be gifted again.
          const mine = !!it.claim?.mine;
          const taken = it.claim?.state === "Taken" && !mine;
          const done = it.claim?.state === "Fulfilled" || it.fulfilled;
          const blocked = data.closed || !!data.blacklisted || !!data.senderBlocked;
          const giftable = !blocked && !taken && !done && (!mine || it.claim?.status === "Claimed") && (it.kind !== "Catalog" || !!p?.available);
          // Prices show in the currency the owner set the wishlist in, as they typed them.
          const fmt = (usd: number | null | undefined) => fmtWish(usd, it.typed, data.currency ?? currency);
          const price = p?.priceUsd ?? it.cashAmountUsd ?? it.estimatedPriceUsd;
          // Cash wishes can be shared: part sent, the rest still to come.
          const cashLeft = it.kind === "Cash" ? (it.cashRemainingUsd ?? null) : null;
          const cashSent = it.kind === "Cash" ? (it.cashRaisedUsd ?? 0) : 0;
          const shortOfAmount = cashLeft != null && cashLeft > 0;
          return (
            <li key={it.id} className={cx(data.closed && "opacity-70")}>
              <div className="relative">
                {p ? (
                  <ProductArt emoji={p.emoji} tint={p.tint} src={p.image} size="lg" label={p.name} />
                ) : it.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.imageUrl} alt={it.name} referrerPolicy="no-referrer" className="aspect-square w-full rounded-2xl object-cover" />
                ) : (
                  <ProductArt emoji={it.kind === "Cash" ? "💸" : "🎁"} tint={it.kind === "Cash" ? "sage" : "lavender"} size="lg" label={it.name} />
                )}
                <div className="absolute top-2 left-2 flex flex-col gap-1">
                  {done ? (
                    <Badge tone="success" icon={CheckCircle2}>Fulfilled</Badge>
                  ) : mine ? (
                    <Badge tone="gold">{it.claim?.status === "Claimed" ? "You're fulfilling this" : it.claim?.status === "SenderCompleted" ? `Waiting for ${data.owner.firstName}` : "Confirming"}</Badge>
                  ) : taken ? (
                    <Badge tone="neutral">Someone&apos;s fulfilling this</Badge>
                  ) : it.partial ? (
                    <Badge tone="gold">Partly fulfilled</Badge>
                  ) : times > 0 ? (
                    <Badge tone="success" icon={CheckCircle2}>{giftedLabel(times)}</Badge>
                  ) : index === 0 ? (
                    <Badge tone="gold">★ Most wanted</Badge>
                  ) : null}
                  {it.kind === "Cash" && <Badge tone="plum">Cash</Badge>}
                  {p && !p.available && <Badge tone="warning">Unavailable</Badge>}
                </div>
              </div>
              <p className="mt-2.5 line-clamp-2 text-sm font-semibold">{it.name}</p>
              <p className="text-xs text-ink-500">
                {p ? p.vendor : it.kind === "Custom" ? "From another shop · vendors source it" : `${data.owner.firstName} would love cash`}
              </p>
              {it.url && (
                <a href={it.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-plum-700 hover:underline">
                  <ExternalLink className="size-3" aria-hidden /> See it on {new URL(it.url).hostname.replace(/^www\./, "")}
                </a>
              )}
              {it.notes && <p className="mt-1 text-xs text-ink-700 italic">“{it.notes}”</p>}
              {it.kind === "Cash" && it.cashAmountUsd != null && cashSent > 0 && !done && (
                <div className="mt-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-label="Sent so far" aria-valuemin={0} aria-valuemax={it.cashAmountUsd} aria-valuenow={cashSent}>
                    <div className="h-full rounded-full bg-success-600" style={{ width: `${Math.min(100, (cashSent / it.cashAmountUsd) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">{fmt(cashSent)} sent · <span className="font-semibold text-ink-700">{fmt(cashLeft ?? 0)} to go</span></p>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-sm font-bold tabular">{shortOfAmount && cashSent > 0 ? `${fmt(cashLeft!)} left` : price != null ? `${it.kind === "Custom" ? "~" : ""}${fmt(price)}` : ""}</span>
                {!giftable ? (
                  <span className="text-xs text-ink-400">
                    {data.closed ? "List closed" : data.blacklisted ? "Paused" : done ? "Fulfilled" : taken ? "Taken" : mine ? "Done, thank you" : data.senderBlacklisted ? "Not available" : data.senderBlocked ? "Add your date of birth" : "Not available"}
                  </span>
                ) : it.kind === "Catalog" ? (
                  <Link href={`/checkout?product=${p!.id}&wl=${data.token}&item=${it.id}`} className="inline-flex items-center gap-1 rounded-lg bg-plum-800 px-3 py-1.5 text-xs font-semibold text-ivory-50 hover:bg-plum-700">
                    <Gift className="size-3.5" aria-hidden /> {mine ? "Continue" : "Gift this"}
                  </Link>
                ) : it.kind === "Cash" ? (
                  <button type="button" onClick={() => setCash(it)} className="inline-flex items-center gap-1 rounded-lg bg-plum-800 px-3 py-1.5 text-xs font-semibold text-ivory-50 hover:bg-plum-700">
                    <Banknote className="size-3.5" aria-hidden /> {it.partial || cashSent > 0 ? "Add to it" : "Send cash"}
                  </button>
                ) : (
                  <button type="button" onClick={() => setSourcing(it)} className="inline-flex items-center gap-1 rounded-lg bg-plum-800 px-3 py-1.5 text-xs font-semibold text-ivory-50 hover:bg-plum-700">
                    <Sparkles className="size-3.5" aria-hidden /> Get quotes
                  </button>
                )}
              </div>
              {mine && it.claim?.status === "Claimed" && !blocked && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {shortOfAmount && cashSent > 0 ? (
                    // Sent part of a cash wish: let someone else send the rest.
                    <Button size="sm" variant="secondary" loading={claim.pending} onClick={async () => {
                      if ((await claim.run(it.id, "partial")) !== undefined) { toast({ tone: "success", title: "Marked partly fulfilled", body: `Others can now send the remaining ${fmt(cashLeft!)}. Thank you!` }); reload(); }
                    }}>Mark partly fulfilled</Button>
                  ) : (
                    <Button size="sm" variant="secondary" loading={claim.pending} onClick={async () => {
                      if ((await claim.run(it.id, "complete")) !== undefined) { toast({ tone: "success", title: "Marked completed", body: `${data.owner.firstName} will be asked to confirm.` }); reload(); }
                    }}>Mark completed</Button>
                  )}
                  <Button size="sm" variant="ghost" disabled={claim.pending} onClick={async () => {
                    if ((await claim.run(it.id, "release")) !== undefined) { toast({ tone: "info", title: "Wish released", body: "Someone else can gift it now." }); reload(); }
                  }}>Let someone else</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* Offered while something on the list is still open (or it has no wishes); not once every wish is done or being fulfilled. */}
      {!data.closed && !data.blacklisted && !data.senderBlocked && (data.items.length === 0 || data.items.some(stillOpen)) && <p className="mt-10 text-center text-sm text-ink-500">
        Not sure what to pick? <button type="button" className="font-semibold text-plum-700 underline" onClick={() => setCash("any")}>Send {data.owner.firstName} cash instead</button>
      </p>}
      {sourcing && <SourceWishModal token={data.token} wish={sourcing} ownerName={data.owner.firstName} onClose={() => setSourcing(null)} />}
      {cash && <SendCashModal token={data.token} wish={cash === "any" ? null : cash} ownerName={data.owner.firstName} onClose={() => { setCash(null); reload(); }} />}
    </>
  );
}
