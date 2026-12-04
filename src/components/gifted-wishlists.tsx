"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Gift, X } from "lucide-react";
import { usePagedApi } from "@/shared/lib/api";
import { date } from "@/shared/lib/format";
import { useSession } from "@/shared/lib/session";
import type { Tone } from "@/shared/lib/status";
import { PagedFooter } from "@/shared/ui/data";
import { Drawer } from "@/shared/ui/overlay";
import { Badge, ButtonLink, Card, EmptyState, ErrorState, ProductArt, Spinner, StatusBadge } from "@/shared/ui/primitives";

type GivenGift = {
  kind: "Order" | "Cash"; id: string; reference: string; name: string; amountUsd: number; feeUsd: number; refundedUsd: number; at: string; status: string;
  /** False once it was cancelled or refunded in full: shown, but not added up. */
  counts: boolean;
  receivedAt: string | null; thankYou: string | null;
};
type GivenWish = { id: string | null; kind: string; name: string; emoji: string; tint: string; image: string | null; stage: string | null; stageAt: string | null; givenUsd: number; gifts: GivenGift[] };
type GiftedWishlist = {
  id: string; title: string; occasion: string | null; eventDate: string | null; owner: { firstName: string; city: string }; state: "Open" | "Fulfilled" | "Closed";
  /** Null when the list can't be opened any more (it's private now, say). */
  token: string | null;
  items: number; wishesGifted: number; gifts: number; givenUsd: number; lastGiftAt: string; wishes: GivenWish[];
};

const cashStatus: Record<string, { label: string; tone: Tone }> = {
  Paid: { label: "Paid", tone: "info" },
  PayoutPending: { label: "VeilWish is sending it", tone: "gold" },
  PaidOut: { label: "Sent to their bank", tone: "info" },
  Received: { label: "Received", tone: "success" },
  Refunded: { label: "Refunded to you", tone: "neutral" },
};

/** How the wish itself is going, in the sender's words. */
function stageOf(stage: string | null, owner: string): { label: string; tone: Tone } | null {
  switch (stage) {
    case "Fulfilled": return { label: "Wish fulfilled", tone: "success" };
    case "Received": return { label: `${owner} confirmed it`, tone: "success" };
    case "Gifted": return { label: `Waiting for ${owner} to confirm`, tone: "gold" };
    case "Taken": return { label: "In progress", tone: "plum" };
    case "Partly": return { label: "Partly funded", tone: "gold" };
    case "Open": return { label: "Still open", tone: "neutral" };
    default: return null;
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Gifts that still count; a list whose gifts were all refunded or cancelled says so instead of "0 gifts". */
const howMany = (gifts: number) => (gifts === 0 ? "Refunded or cancelled" : plural(gifts, "gift"));

/** The sender's record of every wishlist they've gifted from. Each opens a panel from the right with what they gave for each wish. */
export function GiftedWishlists() {
  const { data, items, error, loading, reload, setPage } = usePagedApi<GiftedWishlist>("/sender/wishlists/gifted", {}, 10);
  const { fmt } = useSession();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items?.find((w) => w.id === openId);
  if (loading && !data) return <Spinner />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!items?.length) return <EmptyState icon={Gift} title="You haven't gifted from a wishlist yet" description="Once you do, you'll see each list here with what you gave and how it's going." />;
  return (
    <>
      <ul className="space-y-3">
        {items.map((w) => (
          <li key={w.id}>
            <button type="button" onClick={() => setOpenId(w.id)} aria-haspopup="dialog" className="block w-full text-left">
              <Card className="flex items-center gap-3 p-4 transition sm:gap-4 hover:shadow-[var(--shadow-pop)]">
                <ProductArt emoji={w.wishes[0]?.emoji ?? "🎁"} tint={w.wishes[0]?.tint} src={w.wishes[0]?.image} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{w.title}</p>
                  <p className="text-xs text-ink-500">{[`For ${w.owner.firstName}`, w.owner.city, w.occasion].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-ink-500">
                    {w.wishesGifted > 0 ? `${plural(w.wishesGifted, "wish", "wishes")} of ${w.items} gifted · ` : ""}{howMany(w.gifts)} · last on {date(w.lastGiftAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular">{fmt(w.givenUsd)}</p>
                  {w.state !== "Open" && <StatusBadge status={w.state} />}
                </div>
                <ChevronRight className="hidden size-5 shrink-0 text-ink-400 sm:block" aria-hidden />
              </Card>
            </button>
          </li>
        ))}
      </ul>
      <PagedFooter data={data} onPage={setPage} className="mt-4 rounded-2xl border bg-white" />
      <Drawer open={!!open} onClose={() => setOpenId(null)} side="right" label={open ? `What you gave on ${open.title}` : "What you gave"}>
        {open && <Breakdown w={open} onClose={() => setOpenId(null)} />}
      </Drawer>
    </>
  );
}

function Breakdown({ w, onClose }: { w: GiftedWishlist; onClose: () => void }) {
  const { fmt } = useSession();
  const fees = w.wishes.flatMap((x) => x.gifts).filter((g) => g.counts).reduce((sum, g) => sum + g.feeUsd, 0);
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 p-5">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold break-words text-plum-900">{w.title}</h2>
          <p className="mt-1 text-sm text-ink-500">{[`For ${w.owner.firstName}`, w.owner.city, w.eventDate && date(w.eventDate)].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" autoFocus onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>
      <div className="flex-1 space-y-5 p-5">
        <div className="rounded-2xl bg-plum-50 p-5 text-center">
          <p className="text-xs font-semibold text-plum-800">You gave</p>
          <p className="mt-1 text-3xl font-bold break-words text-plum-900 tabular">{fmt(w.givenUsd)}</p>
          <p className="mt-1 text-sm text-ink-500">{howMany(w.gifts)}{w.wishesGifted > 0 && ` for ${plural(w.wishesGifted, "wish", "wishes")}`}{fees > 0 && ` · plus ${fmt(fees)} in fees`}</p>
        </div>
        {w.wishes.map((wish) => <Wish key={wish.id ?? wish.kind} wish={wish} owner={w.owner.firstName} />)}
        <p className="text-xs text-ink-500">Only your own gifts are shown here.</p>
      </div>
      <div className="sticky bottom-0 border-t border-ink-100 bg-white p-5">
        {w.token ? (
          <ButtonLink href={`/w/${w.token}`} variant="secondary" className="w-full justify-center">Open the wishlist</ButtonLink>
        ) : (
          <p className="text-center text-xs text-ink-500">This wishlist can&apos;t be opened any more. Your record of it stays here.</p>
        )}
      </div>
    </div>
  );
}

function Wish({ wish, owner }: { wish: GivenWish; owner: string }) {
  const { fmt } = useSession();
  const stage = stageOf(wish.stage, owner);
  return (
    <section className="rounded-2xl border border-ink-100">
      <div className="flex items-start gap-3 p-4">
        <ProductArt emoji={wish.emoji} tint={wish.tint} src={wish.image} size="sm" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold break-words text-ink-900">{wish.name}</h3>
          {stage && <Badge tone={stage.tone} className="mt-1">{stage.label}</Badge>}
          {stage && wish.stage === "Fulfilled" && wish.stageAt && <p className="mt-1 text-xs text-ink-500">{date(wish.stageAt)}</p>}
        </div>
        <p className="text-sm font-semibold tabular">{fmt(wish.givenUsd)}</p>
      </div>
      <ul className="divide-y divide-ink-100 border-t border-ink-100">
        {wish.gifts.map((g) => <GiftRow key={g.id} g={g} wish={wish} owner={owner} />)}
      </ul>
    </section>
  );
}

function GiftRow({ g, wish, owner }: { g: GivenGift; wish: GivenWish; owner: string }) {
  const { fmt } = useSession();
  const cash = cashStatus[g.status];
  return (
    <li className="space-y-1 px-4 py-3 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {g.kind === "Order" && g.name !== wish.name && <p className="font-semibold break-words text-ink-900">{g.name}</p>}
          <p className="text-ink-500">
            {g.kind === "Order" ? <Link href={`/orders/${g.id}`} className="font-semibold text-plum-700 underline underline-offset-2">{g.reference}</Link> : g.reference} · {date(g.at)}
          </p>
        </div>
        <p className={g.counts ? "font-semibold text-ink-900 tabular" : "text-ink-500 line-through tabular"}>{fmt(g.amountUsd)}</p>
      </div>
      {g.kind === "Cash" && cash ? <Badge tone={cash.tone}>{cash.label}</Badge> : <StatusBadge status={g.status} />}
      {g.feeUsd > 0 && g.counts && <p className="text-ink-500">Plus {fmt(g.feeUsd)} fee</p>}
      {g.counts && g.refundedUsd > 0 && <p className="text-ink-500">{fmt(g.refundedUsd)} refunded to you</p>}
      {g.receivedAt && <p className="text-success-700">{g.kind === "Cash" ? `${owner} confirmed it arrived on ${date(g.receivedAt)}` : `Delivered on ${date(g.receivedAt)}`}</p>}
      {g.thankYou && <p className="rounded-xl bg-plum-50 px-3 py-2 text-sm break-words text-plum-900 italic">“{g.thankYou}”</p>}
    </li>
  );
}
