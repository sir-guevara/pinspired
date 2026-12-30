import { createFileRoute } from "@tanstack/react-router";
import { SignInControls } from "@/components/auth-controls";
import { LooksLibrary } from "@/components/looks-library";
import { SiteHeader } from "@/components/site-header";
import { useAuthSession } from "@/integrations/auth/session";
import { SITE_NAME } from "@/lib/site";

export const Route = createFileRoute("/looks/")({
  head: () => ({
    meta: [{ title: `Looks | ${SITE_NAME}` }, { name: "robots", content: "noindex" }],
  }),
  component: LooksPage,
});

function LooksPage() {
  const { session, isPending } = useAuthSession();
  return (
    <>
      <SiteHeader email={session?.email} />
      {session ? (
        <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
          <div className="mb-8 max-w-2xl">
            <p className="text-sm font-semibold text-band">Your collection</p>
            <h1 className="mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">Looks</h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Bring favorite pins together from different boards to build a mood or plan a room.
            </p>
          </div>
          <LooksLibrary userId={session.id} />
        </main>
      ) : isPending ? (
        <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">Loading your looks…</main>
      ) : (
        <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h1 className="mb-3 text-3xl font-bold">Sign in to see your looks</h1>
          <SignInControls returnTo="/looks" />
        </main>
      )}
    </>
  );
}
