import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Archive,
  EllipsisVertical,
  ExternalLink,
  EyeOff,
  LoaderCircle,
  Palette,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { ItemTile } from "@/components/item-tile";
import { PurchaseDialog } from "@/components/purchase-dialog";
import { AddToLookDialog } from "@/components/look-dialogs";
import { ProgressLine } from "@/components/progress-line";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  deleteBoard,
  archiveBoard,
  refreshBoard,
  updateItem,
  type BoardItem,
  type BoardSummary,
} from "@/lib/boards.functions";
import { boardQuery } from "@/lib/boards.queries";
import { cn } from "@/lib/utils";
import { canArchive, money } from "@/lib/purchases";

export interface BoardFilters {
  show?: string;
  q?: string;
}

type Show = "all" | "needed" | "acquired" | "hidden";
type ItemChange = { item: BoardItem; field: "acquired_at" | "hidden_at"; on: boolean };

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en", { day: "numeric", month: "short" });
}

function ItemMenu({
  item,
  onHide,
  onPurchase,
  onAddToLook,
}: {
  item: BoardItem;
  onHide: () => void;
  onPurchase: () => void;
  onAddToLook: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={`More for ${item.title}`}>
          <EllipsisVertical aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="py-2.5" onSelect={onAddToLook}>
          <Palette aria-hidden />
          Add to a look
        </DropdownMenuItem>
        <DropdownMenuItem className="py-2.5" onSelect={onPurchase}>
          Price and shop
        </DropdownMenuItem>
        {item.link ? (
          <DropdownMenuItem asChild className="py-2.5">
            <a href={item.link} target="_blank" rel="noopener noreferrer">
              <ShoppingBag aria-hidden />
              Open {item.domain ?? "link"}
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild className="py-2.5">
          <a
            href={`https://www.pinterest.com/pin/${item.pinId}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden />
            Open on Pinterest
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem className="py-2.5" onSelect={onHide}>
          {item.hiddenAt ? <Undo2 aria-hidden /> : <EyeOff aria-hidden />}
          {item.hiddenAt ? "Put back on the list" : "Hide, not an item"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BoardTracker({
  userId,
  board,
  items,
  filters,
  onFilter,
}: {
  userId: string;
  board: BoardSummary;
  items: BoardItem[];
  filters: BoardFilters;
  onFilter: (next: BoardFilters) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const runUpdate = useServerFn(updateItem);
  const runRefresh = useServerFn(refreshBoard);
  const runDelete = useServerFn(deleteBoard);
  const runArchive = useServerFn(archiveBoard);
  const [purchaseItem, setPurchaseItem] = useState<BoardItem | null>(null);
  const [lookItem, setLookItem] = useState<BoardItem | null>(null);
  const queryKey = boardQuery(userId, board.id).queryKey;

  const listed = items.filter((item) => !item.hiddenAt);
  const hidden = items.filter((item) => item.hiddenAt);
  const acquired = listed.filter((item) => item.acquiredAt);
  const needed = listed.filter((item) => !item.acquiredAt);

  const views: { value: Show; label: string; items: BoardItem[] }[] = [
    { value: "all", label: "All", items: listed },
    { value: "needed", label: "Still looking", items: needed },
    { value: "acquired", label: "Got it", items: acquired },
    ...(hidden.length > 0 ? [{ value: "hidden" as const, label: "Hidden", items: hidden }] : []),
  ];
  const view = views.find((option) => option.value === filters.show) ?? views[0];
  const show: Show = view?.value ?? "all";
  const search = (filters.q ?? "").trim().toLowerCase();
  const visible = (view?.items ?? listed).filter(
    (item) =>
      !search ||
      item.title.toLowerCase().includes(search) ||
      (item.domain ?? "").toLowerCase().includes(search) ||
      (item.shop ?? "").toLowerCase().includes(search),
  );

  function patchItem(id: string, patch: Partial<BoardItem>) {
    queryClient.setQueryData(queryKey, (current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
          }
        : current,
    );
  }

  const change = useMutation({
    mutationFn: ({ item, field, on }: ItemChange) =>
      runUpdate({ data: { itemId: item.id, field, on } }),
    onMutate: async ({ item, field, on }) => {
      await queryClient.cancelQueries({ queryKey });
      const value = on ? new Date().toISOString() : null;
      patchItem(item.id, field === "acquired_at" ? { acquiredAt: value } : { hiddenAt: value });
    },
    onError: (_error, { item, field }) => {
      // Put back only the field that failed, so other taps made meanwhile stay.
      patchItem(
        item.id,
        field === "acquired_at" ? { acquiredAt: item.acquiredAt } : { hiddenAt: item.hiddenAt },
      );
      toast.error(`"${item.title}" wasn't saved. Please try again.`);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["boards", userId] }),
      ]);
    },
  });

  function apply(item: BoardItem, field: ItemChange["field"], on: boolean) {
    change.mutate({ item, field, on });
    const leavesView = field === "hidden_at" || show === "needed" || show === "acquired";
    if (!leavesView) return;
    const message =
      field === "hidden_at"
        ? on
          ? "Hidden from this board."
          : "Back on the list."
        : on
          ? "Got it."
          : "Back to still looking.";
    const changed: BoardItem =
      field === "hidden_at"
        ? { ...item, hiddenAt: on ? "now" : null }
        : { ...item, acquiredAt: on ? new Date().toISOString() : null };
    toast(message, {
      description: item.title,
      action: { label: "Undo", onClick: () => change.mutate({ item: changed, field, on: !on }) },
    });
  }

  const refresh = useMutation({
    mutationFn: () => runRefresh({ data: { boardId: board.id } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["boards", userId] }),
      ]);
      toast(
        result.added === 0
          ? "No new pins since last time."
          : `Added ${result.added} new ${result.added === 1 ? "item" : "items"}.`,
      );
    },
    onError: () => toast.error("The board couldn't be checked. Please try again."),
  });

  const remove = useMutation({
    mutationFn: () => runDelete({ data: { boardId: board.id } }),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: ["boards", userId] });
      await navigate({ to: "/" });
      queryClient.removeQueries({ queryKey });
      toast("Board removed from your tracker.");
    },
    onError: () => toast.error("The board wasn't removed. Please try again."),
  });

  const archive = useMutation({
    mutationFn: () => runArchive({ data: { boardId: board.id, archive: !board.archivedAt } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["boards", userId] }),
      ]);
      toast(
        board.archivedAt
          ? "Board restored to your collection."
          : "Board archived. Your items and details are kept.",
      );
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <main>
      <section className="bg-band text-band-foreground">
        <div className="mx-auto max-w-7xl px-4 pt-2 pb-8 sm:px-6 lg:pb-10">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            All boards
          </Link>
          <div className="mt-1 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <h1 className="min-w-0 text-4xl leading-none font-extrabold tracking-tight break-words sm:text-5xl">
              {board.name}
            </h1>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="outline"
                className="h-11"
                disabled={
                  archive.isPending ||
                  (!board.archivedAt && !canArchive(listed.length, acquired.length))
                }
                onClick={() => archive.mutate()}
              >
                <Archive aria-hidden />
                {archive.isPending
                  ? "Saving"
                  : board.archivedAt
                    ? "Restore board"
                    : "Archive board"}
              </Button>
              <Button
                className="h-11 px-5"
                disabled={refresh.isPending}
                onClick={() => refresh.mutate()}
              >
                {refresh.isPending ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                {refresh.isPending ? "Checking" : "Check for new pins"}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" className="h-11 px-4 hover:bg-card/50">
                    <Trash2 aria-hidden />
                    Remove board
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {board.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This deletes the board here, along with everything you've ticked off on it.
                      Your board on Pinterest stays as it is.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction
                      className={buttonVariants({ variant: "destructive" })}
                      onClick={() => remove.mutate()}
                    >
                      Remove board
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          {board.archivedAt ? (
            <p className="mt-4 font-medium">
              Archived — your items, progress and purchase details are kept.
            </p>
          ) : !canArchive(listed.length, acquired.length) ? (
            <p className="mt-4 text-sm">
              You can archive this board once every item on your list is acquired.
            </p>
          ) : null}
          <div className="mt-7 flex items-center gap-4">
            <p className="shrink-0 font-display text-xl font-bold tabular-nums">
              {acquired.length} of {listed.length} acquired
            </p>
            <ProgressLine
              acquired={acquired.length}
              total={listed.length}
              label="Board progress"
              className="flex-1"
            />
          </div>
          <div className="mt-4 rounded-xl bg-card/60 px-4 py-3 text-card-foreground">
            <p className="font-display text-xl font-bold tabular-nums">
              {money(board.spentCents)} spent
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              USD · Prices recorded for {board.pricedItems} of {acquired.length} acquired items.
              Hidden items aren't counted.
            </p>
          </div>
          {board.sourcePinCount > board.imported ? (
            <p className="mt-4 text-sm">
              Pinterest counts {board.sourcePinCount} pins on this board but only shares{" "}
              {board.imported} publicly, so those are the ones here.
            </p>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {views.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === show}
                onClick={() => {
                  const { show: _show, ...rest } = filters;
                  onFilter(option.value === "all" ? rest : { ...rest, show: option.value });
                }}
                className={cn(
                  "min-h-11 cursor-pointer rounded-full border px-4 text-sm font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  option.value === show
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-card hover:bg-accent",
                )}
              >
                {option.label} {option.items.length}
              </button>
            ))}
          </div>
          <div className="relative md:w-72">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Search items"
              placeholder="Search items"
              value={filters.q ?? ""}
              onChange={(event) => {
                const { q: _q, ...rest } = filters;
                onFilter(event.target.value ? { ...rest, q: event.target.value } : rest);
              }}
              className="h-11 bg-card pl-9 text-base md:text-sm"
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">
            {search
              ? `Nothing matches "${filters.q?.trim() ?? ""}".`
              : show === "needed"
                ? "Nothing left to find. You've got the whole board."
                : show === "acquired"
                  ? "Nothing ticked off yet. Tap a picture when you get that item."
                  : "No items here."}
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((item, index) => (
              <li
                key={item.id}
                className="min-w-0 [contain-intrinsic-size:auto_360px] [content-visibility:auto]"
              >
                <ItemTile
                  id={item.id}
                  title={item.title}
                  imageUrl={item.imageUrl}
                  color={item.color}
                  acquired={item.acquiredAt !== null}
                  acquiredLabel={item.acquiredAt ? dayLabel(item.acquiredAt) : null}
                  onToggle={() => apply(item, "acquired_at", item.acquiredAt === null)}
                  eager={index < 5}
                >
                  <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1">
                    <div className="min-w-0 pt-1">
                      <h2 className="line-clamp-2 font-sans text-sm leading-snug font-medium">
                        {item.title}
                      </h2>
                      {item.domain ? (
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {item.domain}
                        </p>
                      ) : null}
                      {item.priceCents !== null || item.shop ? (
                        <p className="mt-1 text-sm font-medium">
                          {item.priceCents !== null ? money(item.priceCents) : ""}
                          {item.priceCents !== null && item.shop ? " · " : ""}
                          {item.shop}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        className="min-h-9 cursor-pointer text-left text-xs font-medium underline underline-offset-4"
                        onClick={() => setPurchaseItem(item)}
                        aria-label={`Price and shop for ${item.title}`}
                      >
                        {item.priceCents !== null || item.shop
                          ? "Edit price and shop"
                          : "Add price and shop"}
                      </button>
                    </div>
                    <ItemMenu
                      item={item}
                      onPurchase={() => setPurchaseItem(item)}
                      onAddToLook={() => setLookItem(item)}
                      onHide={() => apply(item, "hidden_at", item.hiddenAt === null)}
                    />
                  </div>
                </ItemTile>
              </li>
            ))}
          </ul>
        )}
      </section>
      {lookItem ? (
        <AddToLookDialog
          key={lookItem.id}
          userId={userId}
          item={lookItem}
          open
          onOpenChange={(open) => {
            if (!open) setLookItem(null);
          }}
        />
      ) : null}
      {purchaseItem ? (
        <PurchaseDialog
          key={purchaseItem.id}
          item={purchaseItem}
          userId={userId}
          boardId={board.id}
          onClose={() => setPurchaseItem(null)}
        />
      ) : null}
    </main>
  );
}
