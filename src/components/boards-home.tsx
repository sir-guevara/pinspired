import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { ProgressLine } from "@/components/progress-line";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { importBoard, type BoardSummary } from "@/lib/boards.functions";
import { boardsQuery } from "@/lib/boards.queries";
import { parseBoardLink } from "@/lib/pinterest";
import { money } from "@/lib/purchases";

function AddBoardForm({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const runImport = useServerFn(importBoard);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: (value: string) => runImport({ data: { link: value } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (result.alreadyTracked) {
        toast(
          result.added > 0
            ? `You already track this board. Added ${result.added} new.`
            : "You already track this board. Nothing new on it.",
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["boards", userId] });
      void queryClient.invalidateQueries({ queryKey: ["board", userId, result.boardId] });
      await navigate({ to: "/boards/$boardId", params: { boardId: result.boardId } });
    },
    onError: () => setError("Something went wrong on the way. Please try again."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (add.isPending) return;
    const parsed = parseBoardLink(link);
    if (parsed.kind === "invalid") {
      setError(parsed.message);
      return;
    }
    setError(null);
    add.mutate(link);
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      <label htmlFor="board-link" className="font-medium">
        Pinterest board link
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <Input
          id="board-link"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="pinterest.com/name/board-name"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          aria-invalid={error !== null}
          aria-describedby="board-link-note"
          className="h-12 bg-card text-base text-card-foreground md:text-base"
        />
        <Button type="submit" disabled={add.isPending} className="h-12 px-6 text-base">
          {add.isPending ? (
            <>
              <LoaderCircle aria-hidden className="animate-spin" />
              Reading pins
            </>
          ) : (
            "Track this board"
          )}
        </Button>
      </div>
      <p
        id="board-link-note"
        role={error ? "alert" : "status"}
        className={
          error
            ? "mt-3 rounded-lg bg-card p-3 text-sm font-medium text-destructive"
            : "mt-3 text-sm"
        }
      >
        {error ??
          (add.isPending
            ? "Hang on, big boards can take up to a minute."
            : "The board needs to be visible to everyone, not secret.")}
      </p>
    </form>
  );
}

function BoardCard({ board }: { board: BoardSummary }) {
  const [main, ...rest] = board.previews;
  return (
    <Link
      to="/boards/$boardId"
      params={{ boardId: board.id }}
      className="group block rounded-xl focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div className="grid aspect-[3/2] grid-cols-[2fr_1fr] gap-1 overflow-hidden rounded-xl bg-muted">
        {main ? (
          <img src={main} alt="" loading="lazy" className="size-full min-h-0 object-cover" />
        ) : null}
        <div className="grid min-h-0 grid-rows-3 gap-1">
          {rest.map((url, index) => (
            <img
              key={index}
              src={url}
              alt=""
              loading="lazy"
              className="size-full min-h-0 object-cover"
            />
          ))}
        </div>
      </div>
      <h3 className="mt-3 truncate text-xl font-bold underline-offset-4 group-hover:underline">
        {board.name}
      </h3>
      <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
        {board.acquired} of {board.total} acquired
      </p>
      <p className="mt-1 text-sm font-medium tabular-nums">
        {money(board.spentCents)} spent{board.archivedAt ? " · Archived" : ""}
      </p>
      <ProgressLine
        acquired={board.acquired}
        total={board.total}
        label={`${board.name} progress`}
        className="mt-2 h-2 bg-secondary"
      />
    </Link>
  );
}

export function BoardsHome({ userId }: { userId: string }) {
  const boards = useQuery(boardsQuery(userId));
  const active = (boards.data ?? []).filter((board) => !board.archivedAt);
  const archived = (boards.data ?? []).filter((board) => board.archivedAt);
  return (
    <main>
      <section className="bg-band text-band-foreground">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6 lg:pt-10 lg:pb-14">
          <h1 className="mb-6 text-4xl font-extrabold tracking-tight sm:text-5xl">
            What are you collecting?
          </h1>
          <AddBoardForm userId={userId} />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
        <h2 className="text-2xl font-bold tracking-tight">Your boards</h2>
        {boards.isPending ? (
          <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="aspect-[3/2] rounded-xl" />
            ))}
          </div>
        ) : boards.isError ? (
          <div className="mt-4">
            <p>Your boards didn't load.</p>
            <Button className="mt-3" onClick={() => void boards.refetch()}>
              Try again
            </Button>
          </div>
        ) : active.length === 0 ? (
          <p className="mt-3 max-w-prose leading-relaxed text-muted-foreground">
            {archived.length > 0
              ? "Your finished boards are in the archive below. Paste a new link to start collecting again."
              : "No boards yet. Paste a link above and its pins will show up here, ready to tick off."}
          </p>
        ) : (
          <ul className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((board) => (
              <li key={board.id} className="min-w-0">
                <BoardCard board={board} />
              </li>
            ))}
          </ul>
        )}
        {archived.length > 0 ? (
          <details className="mt-12 border-t border-border pt-6">
            <summary className="min-h-11 cursor-pointer text-xl font-bold">
              Archived boards ({archived.length})
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">
              Your items and purchase details are kept. Open a board to restore it.
            </p>
            <ul className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {archived.map((board) => (
                <li key={board.id} className="min-w-0">
                  <BoardCard board={board} />
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </main>
  );
}
