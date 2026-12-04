"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Gift, Link2 } from "lucide-react";
import { usePagedApi } from "@/shared/lib/api";
import { PagedFooter } from "@/shared/ui/data";
import { Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, SearchInput, Skeleton, Tabs } from "@/shared/ui/primitives";
import { GiftedWishlists } from "@/components/gifted-wishlists";
import { WishlistTile } from "@/components/wishlist-tile";
import type { WishlistCard } from "@/lib/types";

/** Wishlists to gift from, and the sender's record of the ones they've already gifted from (also at ?tab=gifted). */
export default function WishlistsPage() {
  const [tab, setTab] = useState<"browse" | "gifted">("browse");
  useEffect(() => {
    if (new URL(window.location.href).searchParams.get("tab") === "gifted") setTab("gifted");
  }, []);
  return (
    <>
      <PageHeader title="Wishlists" description="Gift exactly what they hoped for. Their address stays private — we deliver for you." />
      <Tabs className="mb-6 w-fit max-w-full" value={tab} onChange={setTab} tabs={[{ value: "browse", label: "Find a wishlist" }, { value: "gifted", label: "Wishlists I've gifted" }]} />
      {tab === "gifted" ? <GiftedWishlists /> : <FindWishlist />}
    </>
  );
}

function FindWishlist() {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const { data: paged, items: data, error, loading, reload, setPage, search, setSearch } = usePagedApi<WishlistCard>("/sender/wishlists/discover", {}, 12);

  const openLink = () => {
    const token = link.trim().split("/w/").pop()?.split(/[?#]/)[0]?.trim();
    if (!token || !/^[A-Za-z0-9_-]{8,}$/.test(token)) {
      setLinkError("Paste the full wishlist link you were sent, e.g. …/w/AbC123xyz");
      return;
    }
    setLinkError(null);
    router.push(`/w/${token}`);
  };

  return (
    <>
      <Card className="mb-8 p-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            openLink();
          }}
        >
          <Field label="Got a private wishlist link?" error={linkError} className="min-w-[260px] flex-1">
            {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!linkError} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…/w/…" />}
          </Field>
          <Button type="submit" icon={Link2}>
            Open wishlist
          </Button>
        </form>
      </Card>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-plum-900">Public wishlists</h2>
        <SearchInput value={search} onChange={setSearch} label="Search wishlists" placeholder="Name or occasion" className="w-full sm:w-72" />
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      )}
      {data?.length === 0 && <EmptyState icon={Gift} title="No public wishlists found" description="Most wishlists are shared privately by link. Ask your friend for theirs." />}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data?.map((w) => (
          <li key={w.id}>
            <WishlistTile w={w} />
          </li>
        ))}
      </ul>
      <PagedFooter data={paged} onPage={setPage} className="mt-4 rounded-2xl border bg-white" />
    </>
  );
}
