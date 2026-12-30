import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateLookDialog } from "@/components/look-dialogs";
import type { LookSummary } from "@/lib/looks.functions";
import { looksQuery } from "@/lib/looks.queries";

function LookCard({ look }: { look: LookSummary }) {
  return (
    <Link
      to="/looks/$lookId"
      params={{ lookId: look.id }}
      className="group block min-w-0 rounded-xl focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-xl bg-muted">
        {look.previews.length ? (
          look.previews.map((image, index) => (
            <img
              key={`${look.id}-${index}`}
              src={image}
              alt=""
              loading="lazy"
              className="size-full min-h-0 object-cover"
            />
          ))
        ) : (
          <div className="col-span-2 row-span-2 grid place-items-center bg-band/10 text-band">
            <Sparkles aria-hidden className="size-9" />
          </div>
        )}
      </div>
      <h3 className="mt-3 truncate text-lg font-bold underline-offset-4 group-hover:underline">
        {look.name}
      </h3>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {look.itemCount} {look.itemCount === 1 ? "pin" : "pins"}
      </p>
    </Link>
  );
}

export function LooksLibrary({ userId }: { userId: string }) {
  const [createOpen, setCreateOpen] = useState(false);
  const looks = useQuery(looksQuery(userId));
  return (
    <section className="mx-auto max-w-7xl px-4 pt-7 sm:px-6 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Looks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Collect pins from different boards.</p>
        </div>
        <Button variant="outline" size="sm" className="min-h-9" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden />
          New look
        </Button>
      </div>
      {looks.isPending ? (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {[0, 1].map((key) => (
            <Skeleton key={key} className="aspect-[4/3] rounded-xl" />
          ))}
        </div>
      ) : looks.isError ? (
        <p className="mt-4 text-sm text-destructive">Your looks couldn’t load.</p>
      ) : looks.data.length === 0 ? (
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="mt-4 flex w-full items-center gap-3 rounded-xl border border-dashed border-border px-4 py-4 text-left text-sm text-muted-foreground transition-colors hover:border-band/50 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:max-w-xl"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-band/10 text-band">
            <Sparkles aria-hidden className="size-5" />
          </span>
          <span>
            <span className="block font-semibold text-foreground">Create your first look</span>
            <span className="mt-0.5 block">Bring favorite pins together from any board.</span>
          </span>
        </button>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {looks.data.map((look) => (
            <li key={look.id}>
              <LookCard look={look} />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm font-semibold text-muted-foreground transition-colors hover:border-band/50 hover:bg-muted/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <Plus aria-hidden className="size-5" />
              Create a look
            </button>
          </li>
        </ul>
      )}
      <CreateLookDialog userId={userId} open={createOpen} onOpenChange={setCreateOpen} />
    </section>
  );
}
