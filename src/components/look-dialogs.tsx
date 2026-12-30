import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addItemToLook, addItemsToLook, createLook } from "@/lib/looks.functions";
import { looksQuery } from "@/lib/looks.queries";
import { boardQuery, boardsQuery } from "@/lib/boards.queries";
import type { BoardItem } from "@/lib/boards.functions";

export function CreateLookDialog({
  userId,
  open,
  onOpenChange,
}: {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useServerFn(createLook);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (value: string) => create({ data: { name: value } }),
    onSuccess: async (look) => {
      await queryClient.invalidateQueries({ queryKey: ["looks", userId] });
      setName("");
      setError(null);
      onOpenChange(false);
      await router.navigate({ to: "/looks/$lookId", params: { lookId: look.id } });
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Couldn't create that look."),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(name.trim());
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a look</DialogTitle>
          <DialogDescription>
            Name a mood board, then gather pins from any of your tracked boards.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <Input
            autoFocus
            maxLength={80}
            placeholder="e.g. Warm and minimal"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={!name.trim() || mutation.isPending}>
            {mutation.isPending ? "Creating…" : "Create look"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddToLookDialog({
  userId,
  item,
  open,
  onOpenChange,
}: {
  userId: string;
  item: BoardItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const create = useServerFn(createLook);
  const add = useServerFn(addItemToLook);
  const looks = useQuery({ ...looksQuery(userId), enabled: open });
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const addMutation = useMutation({
    mutationFn: (lookId: string) => add({ data: { lookId, itemId: item.id } }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["looks", userId] }),
        queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] === "look" && query.queryKey[1] === userId,
        }),
      ]);
      onOpenChange(false);
      if (result.added) toast("Added to look.", { description: item.title });
      else toast("That item is already in this look.", { description: item.title });
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Couldn't add that item."),
  });
  const createAndAdd = useMutation({
    mutationFn: async (value: string) => {
      const look = await create({ data: { name: value } });
      await add({ data: { lookId: look.id, itemId: item.id } });
      return look;
    },
    onSuccess: async (look) => {
      await queryClient.invalidateQueries({ queryKey: ["looks", userId] });
      setName("");
      onOpenChange(false);
      toast(`Added to ${look.name}.`, { description: item.title });
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Couldn't create that look."),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    createAndAdd.mutate(name.trim());
  }
  const busy = addMutation.isPending || createAndAdd.isPending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to a look</DialogTitle>
          <DialogDescription>
            Choose a look for “{item.title}”, or create one now.
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-60 gap-2 overflow-y-auto">
          {looks.isPending ? (
            <p className="py-3 text-sm text-muted-foreground">Loading your looks…</p>
          ) : null}
          {looks.data?.map((look) => (
            <button
              key={look.id}
              type="button"
              disabled={busy}
              onClick={() => addMutation.mutate(look.id)}
              className="flex min-h-12 items-center justify-between rounded-md border border-border px-3 text-left hover:bg-accent disabled:opacity-50"
            >
              <span className="truncate font-medium">{look.name}</span>
              <span className="ml-3 shrink-0 text-sm text-muted-foreground">
                {look.itemCount} {look.itemCount === 1 ? "pin" : "pins"}
              </span>
            </button>
          ))}
          {!looks.isPending && !looks.isError && looks.data?.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">You don’t have any looks yet.</p>
          ) : null}
          {looks.isError ? (
            <p role="alert" className="py-2 text-sm text-destructive">
              Your looks couldn’t load. Close this and try again.
            </p>
          ) : null}
        </div>
        <form onSubmit={submit} className="grid gap-3 border-t border-border pt-4">
          <label htmlFor="new-look-name" className="text-sm font-medium">
            Create a new look
          </label>
          <Input
            id="new-look-name"
            maxLength={80}
            placeholder="e.g. Reading nook"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="outline" disabled={!name.trim() || busy}>
            {createAndAdd.isPending ? "Creating…" : "Create and add pin"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddPinsToLookDialog({
  userId,
  lookId,
  existingItemIds,
  open,
  onOpenChange,
}: {
  userId: string;
  lookId: string;
  existingItemIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const boards = useQuery({ ...boardsQuery(userId), enabled: open });
  const addMany = useServerFn(addItemsToLook);
  const [boardId, setBoardId] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const pins = useQuery({
    ...boardQuery(userId, boardId),
    enabled: open && Boolean(boardId),
  });
  const existing = new Set(existingItemIds);
  const addMutation = useMutation({
    mutationFn: () => addMany({ data: { lookId, itemIds: [...selected] } }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["look", userId, lookId] }),
        queryClient.invalidateQueries({ queryKey: ["looks", userId] }),
      ]);
      setSelected(new Set());
      setError(null);
      onOpenChange(false);
      toast(
        result.added
          ? `Added ${result.added} ${result.added === 1 ? "pin" : "pins"} to this look.`
          : "Those pins are already in this look.",
      );
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Couldn't add those pins."),
  });
  function changeBoard(value: string) {
    setBoardId(value);
    setSelected(new Set());
    setError(null);
  }
  function close(openNow: boolean) {
    if (!openNow) {
      setSelected(new Set());
      setError(null);
    }
    onOpenChange(openNow);
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add pins to this look</DialogTitle>
          <DialogDescription>
            Choose a board, then select one or more pins to add.
          </DialogDescription>
        </DialogHeader>
        <label htmlFor="look-board-select" className="grid gap-1.5 text-sm font-medium">
          Board
          <select
            id="look-board-select"
            value={boardId}
            onChange={(event) => changeBoard(event.target.value)}
            disabled={boards.isPending || !boards.data?.length}
            className="h-11 rounded-md border border-input bg-background px-3 text-base"
          >
            <option value="">{boards.isPending ? "Loading boards…" : "Choose a board"}</option>
            {boards.data?.map((board) => (
              <option key={board.id} value={board.id}>
                {board.name}
                {board.archivedAt ? " · Archived" : ""}
              </option>
            ))}
          </select>
        </label>
        {boards.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Your boards couldn’t load.
          </p>
        ) : null}
        {!boards.isPending && !boards.isError && boards.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Track a board first, then you can add its pins here.
          </p>
        ) : null}
        {boardId && pins.isPending ? (
          <p className="py-5 text-center text-sm text-muted-foreground">Loading pins…</p>
        ) : null}
        {boardId && pins.isError ? (
          <p role="alert" className="py-5 text-center text-sm text-destructive">
            Pins from this board couldn’t load.
          </p>
        ) : null}
        {pins.data ? (
          pins.data.items.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {pins.data.items.map((item) => {
                const alreadyAdded = existing.has(item.id);
                const isSelected = selected.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={alreadyAdded || addMutation.isPending}
                    onClick={() =>
                      setSelected((current) => {
                        const next = new Set(current);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                    className={`min-w-0 overflow-hidden rounded-lg border text-left transition-colors disabled:opacity-50 ${isSelected ? "border-primary bg-accent ring-2 ring-primary" : "border-border hover:bg-accent/50"}`}
                  >
                    <div
                      className="relative aspect-[4/5] bg-muted"
                      style={item.color ? { backgroundColor: item.color } : undefined}
                    >
                      <img
                        src={item.imageUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      {alreadyAdded ? (
                        <span className="absolute right-1.5 bottom-1.5 rounded-full bg-background/95 px-2 py-1 text-xs font-medium">
                          In look
                        </span>
                      ) : null}
                    </div>
                    <span className="block truncate px-2 py-2 text-xs font-medium">
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="py-5 text-center text-sm text-muted-foreground">
              This board has no pins to add.
            </p>
          )
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">{selected.size} selected</p>
          <Button
            type="button"
            disabled={!selected.size || addMutation.isPending}
            onClick={() => addMutation.mutate()}
          >
            {addMutation.isPending ? "Adding…" : `Add ${selected.size || "pins"}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
