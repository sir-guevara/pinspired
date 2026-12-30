import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SignInControls } from "@/components/auth-controls";
import { BoardTracker, type BoardFilters } from "@/components/board-tracker";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthSession } from "@/integrations/auth/session";
import { boardQuery } from "@/lib/boards.queries";
import { SITE_NAME } from "@/lib/site";

const TITLE = `Board | ${SITE_NAME}`;
const DESCRIPTION = "Tick off what you already have from your Pinterest board.";

export const Route = createFileRoute("/boards/$boardId")({
  validateSearch: (search: Record<string, unknown>): BoardFilters => {
    const show = search["show"];
    const q = search["q"];
    return {
      ...(typeof show === "string" ? { show } : {}),
      ...(typeof q === "string" || typeof q === "number" ? { q: String(q) } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      // Boards are private to the person who added them.
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BoardPage,
});

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading board">
      <div className="h-44 bg-band" />
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-8 sm:grid-cols-3 sm:px-6 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }, (_, key) => (
          <Skeleton key={key} className="aspect-[4/5] rounded-lg" />
        ))}
      </div>
    </main>
  );
}

function BoardPage() {
  const { session, isPending } = useAuthSession();
  const { boardId } = Route.useParams();
  return (
    <>
      <SiteHeader email={session?.email} />
      {session ? (
        <SignedInBoard key={boardId} userId={session.id} boardId={boardId} />
      ) : isPending ? (
        <Loading />
      ) : (
        <Notice title="Sign in to see your board">
          <SignInControls returnTo={`/boards/${boardId}`} />
        </Notice>
      )}
    </>
  );
}

function SignedInBoard({ userId, boardId }: { userId: string; boardId: string }) {
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery(boardQuery(userId, boardId));

  if (query.isPending) return <Loading />;
  if (query.isError) {
    return (
      <Notice title="This board didn't load">
        <Button onClick={() => void query.refetch()}>Try again</Button>
      </Notice>
    );
  }
  if (!query.data) {
    return (
      <Notice title="This board isn't in your tracker">
        <Button asChild>
          <Link to="/">See your boards</Link>
        </Button>
      </Notice>
    );
  }
  return (
    <BoardTracker
      userId={userId}
      board={query.data.board}
      items={query.data.items}
      filters={filters}
      onFilter={(next) =>
        void navigate({ to: ".", search: next, replace: true, resetScroll: false })
      }
    />
  );
}
