import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ExternalLink, Palette, Plus, Trash2 } from "lucide-react";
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
import { deleteLook, getLook, removeItemFromLook, renameLook } from "@/lib/looks.functions";
import { lookQuery } from "@/lib/looks.queries";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";

const TITLE = `Look | ${SITE_NAME}`;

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
      ) : (
        <ul className="mt-6 columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 xl:columns-5">
          {current.items.map((item) => (
            <li key={item.id} className="mb-3 inline-block w-full break-inside-avoid sm:mb-4">
              <div
                className="group relative overflow-hidden rounded-lg bg-muted"
                style={item.color ? { backgroundColor: item.color } : undefined}
              >
                <img
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  className="block h-auto w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeItem.mutate(item.id)}
                  disabled={removeItem.isPending}
                  aria-label={`Remove ${item.title} from look`}
                  className="absolute top-2 right-2 grid size-10 place-items-center rounded-full bg-background/90 text-foreground shadow-sm hover:bg-background disabled:opacity-50"
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </div>
              <h2 className="mt-2 line-clamp-2 text-sm font-semibold">{item.title}</h2>
              <Link
                to="/boards/$boardId"
                params={{ boardId: item.boardId }}
                className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                From {item.boardName}
                <ExternalLink aria-hidden className="size-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
