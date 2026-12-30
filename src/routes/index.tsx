import { createFileRoute } from "@tanstack/react-router";
import { BoardsHome } from "@/components/boards-home";
import { Landing } from "@/components/landing";
import { SiteHeader } from "@/components/site-header";
import { useAuthSession } from "@/integrations/auth/session";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

const TITLE = `${SITE_NAME} | Pinterest board tracker`;

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { error?: string; error_description?: string } => {
    const error = search["error"];
    const description = search["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: SITE_DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: SITE_DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { session } = useAuthSession();
  const { error, error_description: description } = Route.useSearch();
  return (
    <>
      <SiteHeader email={session?.email} />
      {session ? (
        <BoardsHome userId={session.id} />
      ) : (
        <Landing signInError={error ? (description ?? "") : null} />
      )}
    </>
  );
}
