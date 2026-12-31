import { useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ExternalLink,
  LayoutGrid,
  Move,
  Palette,
  Plus,
  ShoppingBag,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { SignInControls } from "@/components/auth-controls";
import { AddPinsToLookDialog } from "@/components/look-dialogs";
import { SiteHeader } from "@/components/site-header";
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
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthSession } from "@/integrations/auth/session";
import {
  deleteLook,
  getLook,
  removeItemFromLook,
  renameLook,
  saveLookItemPosition,
  type LookItem,
} from "@/lib/looks.functions";
import { lookQuery } from "@/lib/looks.queries";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";

const TITLE = `Look | ${SITE_NAME}`;

function safeStoreUrl(link: string | null): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function LookPinDetails({
  item,
  removing,
  onRemove,
  gridMode = false,
}: {
  item: LookItem;
  removing: boolean;
  onRemove: () => void;
  gridMode?: boolean;
}) {
  const storeUrl = safeStoreUrl(item.link);
  return (
    <>
      <div
        className={`group relative overflow-hidden rounded-lg bg-muted ${gridMode ? "aspect-[4/5]" : ""}`}
        style={item.color ? { backgroundColor: item.color } : undefined}
      >
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          className={gridMode ? "size-full object-cover" : "block h-auto w-full"}
        />
        <button
          type="button"
          onClick={onRemove}
          disabled={removing}
          aria-label={`Remove ${item.title} from look`}
          className="absolute top-2 right-2 grid size-10 place-items-center rounded-full bg-background/90 text-foreground shadow-sm hover:bg-background disabled:opacity-50"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
      <h2 className="mt-2 line-clamp-2 text-sm font-semibold">{item.title}</h2>
      {storeUrl ? (
        <a
          href={storeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Visit ${item.domain ?? "store"} for ${item.title}`}
          className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
        >
          <ShoppingBag aria-hidden className="size-3.5" />
          Visit {item.domain ?? "store"}
        </a>
      ) : null}
      <Link
        to="/boards/$boardId"
        params={{ boardId: item.boardId }}
        className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        From {item.boardName}
        <ExternalLink aria-hidden className="size-3" />
      </Link>
    </>
  );
}

export const Route = createFileRoute("/looks/$lookId")({
  head: () => ({ meta: [{ title: TITLE }, { name: "robots", content: "noindex" }] }),
  component: LookPage,
});

function LookPage() {
  const { session, isPending } = useAuthSession();
  const { lookId } = Route.useParams();
  return (
    <>
      <SiteHeader email={session?.email} />
      {session ? (
        <LookContent userId={session.id} lookId={lookId} />
      ) : isPending ? (
        <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <Skeleton className="h-64 rounded-xl" />
        </main>
      ) : (
        <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h1 className="mb-5 text-3xl font-bold">Sign in to open this look</h1>
          <SignInControls returnTo={`/looks/${lookId}`} />
        </main>
      )}
    </>
  );
}

function LookContent({ userId, lookId }: { userId: string; lookId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const queryKey = lookQuery(userId, lookId).queryKey;
  const lookQueryFn = useServerFn(getLook);
  const rename = useServerFn(renameLook);
  const remove = useServerFn(removeItemFromLook);
  const deleteRemote = useServerFn(deleteLook);
  const savePositionRemote = useServerFn(saveLookItemPosition);
  const canvasRef = useRef<HTMLUListElement>(null);
  const dragRef = useRef<{
    itemId: string;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [arrangeMode, setArrangeMode] = useState(false);
  const [draftPositions, setDraftPositions] = useState<Record<string, { x: number; y: number }>>(
    {},
  );
  const look = useQuery({
    ...lookQuery(userId, lookId),
    queryFn: () => lookQueryFn({ data: { lookId } }),
  });
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [addPinsOpen, setAddPinsOpen] = useState(false);
  const updateName = useMutation({
    mutationFn: (value: string) => rename({ data: { lookId, name: value } }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["looks", userId] }),
      ]);
      setEditing(false);
      toast(`Look renamed to ${result.name}.`);
    },
    onError: (failure) =>
      toast.error(failure instanceof Error ? failure.message : "The look name wasn't saved."),
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => remove({ data: { lookId, itemId } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["looks", userId] }),
      ]);
    },
    onError: () => toast.error("That pin couldn't be removed. Please try again."),
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteRemote({ data: { lookId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["looks", userId] });
      queryClient.removeQueries({ queryKey });
      await navigate({ to: "/" });
      toast("Look deleted.");
    },
    onError: () => toast.error("That look couldn't be deleted. Please try again."),
  });
  const savePosition = useMutation({
    mutationFn: (position: { itemId: string; x: number; y: number }) =>
      savePositionRemote({ data: { lookId, ...position } }),
    onSettled: async (_result, _error, position) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ["looks", userId] }),
      ]);
      setDraftPositions((current) => {
        const next = { ...current };
        delete next[position.itemId];
        return next;
      });
    },
    onError: (failure) =>
      toast.error("That pin’s position couldn’t be saved.", {
        description: failure instanceof Error ? failure.message : "Please try again.",
      }),
  });
  if (look.isPending)
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <Skeleton className="h-64 rounded-xl" />
      </main>
    );
  if (look.isError)
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-bold">This look didn't load</h1>
        <Button className="mt-4" onClick={() => void look.refetch()}>
          Try again
        </Button>
      </main>
    );
  if (!look.data)
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-bold">This look isn't here</h1>
        <Button asChild className="mt-4">
          <Link to="/">Back to your boards</Link>
        </Button>
      </main>
    );
  const current = look.data;
  function itemPosition(item: (typeof current.items)[number], index: number) {
    const defaults = [22, 50, 78, 39, 65];
    return (
      draftPositions[item.id] ?? {
        x: item.x ?? defaults[index % defaults.length]!,
        y: item.y ?? 30 + Math.floor(index / 3) * 430 + (index % 3) * 40,
      }
    );
  }
  const boardHeight = Math.max(
    650,
    ...current.items.map((item, index) => itemPosition(item, index).y + 460),
  );
  function positionFromPointer(
    event: PointerEvent<HTMLLIElement>,
    drag: NonNullable<typeof dragRef.current>,
  ) {
    const width = canvasRef.current?.getBoundingClientRect().width ?? 1;
    const tileWidth = event.currentTarget.getBoundingClientRect().width;
    const edge = Math.min(50, (tileWidth / 2 / width) * 100);
    return {
      x: Math.min(
        100 - edge,
        Math.max(edge, drag.x + ((event.clientX - drag.startX) / width) * 100),
      ),
      y: Math.min(9600, Math.max(0, drag.y + (event.clientY - drag.startY) / zoom)),
    };
  }
  function beginDrag(event: PointerEvent<HTMLLIElement>, itemId: string, index: number) {
    if ((event.target as HTMLElement).closest("button, a")) return;
    event.preventDefault();
    const position = itemPosition(current.items[index]!, index);
    dragRef.current = {
      itemId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: position.x,
      y: position.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(itemId);
  }
  function moveDrag(event: PointerEvent<HTMLLIElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const position = positionFromPointer(event, drag);
    setDraftPositions((positions) => ({
      ...positions,
      [drag.itemId]: position,
    }));
  }
  function finishDrag(event: PointerEvent<HTMLLIElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const position = positionFromPointer(event, drag);
    dragRef.current = null;
    setDraggingId(null);
    if (Math.abs(position.x - drag.x) < 0.2 && Math.abs(position.y - drag.y) < 2) {
      setDraftPositions((positions) => {
        const next = { ...positions };
        delete next[drag.itemId];
        return next;
      });
      return;
    }
    const rounded = {
      itemId: drag.itemId,
      x: Math.round(position.x * 10) / 10,
      y: Math.round(position.y),
    };
    setDraftPositions((positions) => ({ ...positions, [drag.itemId]: position }));
    savePosition.mutate(rounded);
  }
  function moveWithKeyboard(
    event: KeyboardEvent<HTMLLIElement>,
    item: (typeof current.items)[number],
    index: number,
  ) {
    if (event.target !== event.currentTarget) return;
    const steps: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -2.5, y: 0 },
      ArrowRight: { x: 2.5, y: 0 },
      ArrowUp: { x: 0, y: -30 },
      ArrowDown: { x: 0, y: 30 },
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const currentPosition = itemPosition(item, index);
    const canvasWidth = canvasRef.current?.getBoundingClientRect().width ?? 1;
    const tileWidth = event.currentTarget.getBoundingClientRect().width;
    const edge = Math.min(50, (tileWidth / 2 / canvasWidth) * 100);
    const position = {
      x: Math.min(100 - edge, Math.max(edge, currentPosition.x + step.x)),
      y: Math.min(9600, Math.max(0, currentPosition.y + step.y)),
    };
    setDraftPositions((positions) => ({ ...positions, [item.id]: position }));
    savePosition.mutate({ itemId: item.id, ...position });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed && trimmed !== current.look.name) updateName.mutate(trimmed);
    else setEditing(false);
  }
  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Your boards and looks
      </Link>
      <header className="mt-5 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="min-w-0 flex-1">
          {editing ? (
            <form onSubmit={submit} className="flex max-w-xl flex-wrap gap-2">
              <Input
                autoFocus
                maxLength={80}
                aria-label="Look name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-11 flex-1 text-2xl font-bold"
              />
              <Button type="submit" disabled={!name.trim() || updateName.isPending}>
                {updateName.isPending ? "Saving…" : "Save name"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setName(current.look.name);
                setEditing(true);
              }}
              className="group flex items-center gap-3 text-left"
            >
              <h1 className="break-words text-4xl font-extrabold tracking-tight sm:text-5xl">
                {current.look.name}
              </h1>
              <span className="text-sm text-muted-foreground underline underline-offset-4">
                Rename
              </span>
            </button>
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            {current.items.length} {current.items.length === 1 ? "pin" : "pins"} from your boards
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant="outline" className="min-h-10" onClick={() => setAddPinsOpen(true)}>
            <Plus aria-hidden />
            Add pins
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="min-h-10" disabled={deleteMutation.isPending}>
                <Trash2 aria-hidden />
                Delete look
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {current.look.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the look and its selected pins from this collection. The original
                  board pins stay in your tracker.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep look</AlertDialogCancel>
                <AlertDialogAction
                  className={cn(buttonVariants({ variant: "destructive" }))}
                  onClick={() => deleteMutation.mutate()}
                >
                  Delete look
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </header>
      {current.items.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {arrangeMode ? <Move aria-hidden className="size-4" /> : null}
            {arrangeMode
              ? "Drag pins anywhere to arrange your board. Positions save when you drop them."
              : "Switch to Arrange to move pins around your board."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Look layout" className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={arrangeMode ? "outline" : "default"}
                aria-pressed={!arrangeMode}
                onClick={() => setArrangeMode(false)}
              >
                <LayoutGrid aria-hidden />
                Grid
              </Button>
              <Button
                type="button"
                size="sm"
                variant={arrangeMode ? "default" : "outline"}
                aria-pressed={arrangeMode}
                onClick={() => setArrangeMode(true)}
              >
                <Move aria-hidden />
                Arrange
              </Button>
            </div>
            {arrangeMode ? (
              <div role="group" aria-label="Canvas zoom" className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Zoom out"
                  title="Zoom out"
                  disabled={zoom <= 0.6}
                  onClick={() =>
                    setZoom((value) => Math.max(0.6, Math.round((value - 0.1) * 10) / 10))
                  }
                >
                  <ZoomOut aria-hidden />
                </Button>
                <button
                  type="button"
                  aria-label={`Zoom is ${Math.round(zoom * 100)} percent. Reset zoom.`}
                  title="Reset zoom"
                  onClick={() => setZoom(1)}
                  className="min-w-12 rounded px-2 py-1 text-xs font-medium tabular-nums hover:bg-accent"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Zoom in"
                  title="Zoom in"
                  disabled={zoom >= 1.8}
                  onClick={() =>
                    setZoom((value) => Math.min(1.8, Math.round((value + 0.1) * 10) / 10))
                  }
                >
                  <ZoomIn aria-hidden />
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <AddPinsToLookDialog
        userId={userId}
        lookId={lookId}
        existingItemIds={current.items.map((item) => item.id)}
        open={addPinsOpen}
        onOpenChange={setAddPinsOpen}
      />
      {current.items.length === 0 ? (
        <section className="mx-auto max-w-xl py-16 text-center">
          <Palette aria-hidden className="mx-auto size-10 text-muted-foreground" />
          <h2 className="mt-4 text-xl font-bold">Start collecting a look</h2>
          <p className="mt-2 text-muted-foreground">
            Choose a board and select the pins you want to bring together here.
          </p>
          <Button variant="outline" className="mt-5" onClick={() => setAddPinsOpen(true)}>
            <Plus aria-hidden />
            Choose pins
          </Button>
        </section>
      ) : !arrangeMode ? (
        <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
          {current.items.map((item) => (
            <li key={item.id} className="min-w-0">
              <LookPinDetails
                item={item}
                removing={removeItem.isPending}
                onRemove={() => removeItem.mutate(item.id)}
                gridMode
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 max-h-[75vh] overflow-auto rounded-2xl border border-border">
          <ul
            ref={canvasRef}
            aria-label="Freeform look board. Drag a pin to arrange it."
            className="relative min-h-[650px] bg-muted/25"
            style={{
              minHeight: boardHeight,
              zoom,
              backgroundImage:
                "radial-gradient(color-mix(in oklab, var(--muted-foreground) 16%, transparent) 1px, transparent 1px)",
              backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            }}
          >
            {current.items.map((item, index) => {
              const position = itemPosition(item, index);
              const isDragging = draggingId === item.id;
              return (
                <li
                  key={item.id}
                  tabIndex={0}
                  aria-label={`${item.title}. Drag to arrange, or use arrow keys to move.`}
                  onKeyDown={(event) => moveWithKeyboard(event, item, index)}
                  onPointerDown={(event) => beginDrag(event, item.id, index)}
                  onPointerMove={moveDrag}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                  style={{
                    left: `${position.x}%`,
                    top: position.y,
                    width: "clamp(136px, 21vw, 224px)",
                    transform: "translateX(-50%)",
                  }}
                  className={`absolute touch-none select-none rounded-xl bg-card p-2 shadow-md transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${isDragging ? "z-20 cursor-grabbing shadow-xl ring-2 ring-primary" : "z-0 cursor-grab hover:shadow-lg"}`}
                >
                  <LookPinDetails
                    item={item}
                    removing={removeItem.isPending}
                    onRemove={() => removeItem.mutate(item.id)}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </main>
  );
}
