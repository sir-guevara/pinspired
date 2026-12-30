import { Link } from "@tanstack/react-router";
import { useAuthSession } from "@/integrations/auth/session";
import { AccountControls } from "@/components/auth-controls";
import { SITE_NAME } from "@/lib/site";

export function SiteHeader({ email }: { email?: string | null | undefined }) {
  const { session } = useAuthSession();
  return (
    <header className="bg-band text-band-foreground">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link
          to="/"
          aria-label={SITE_NAME}
          className="inline-flex shrink-0 items-center gap-2 rounded-sm font-display text-2xl font-extrabold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:gap-2.5 sm:text-3xl"
        >
          <img
            src="/auth-logo-512.png"
            alt=""
            width={40}
            height={40}
            className="size-9 sm:size-10"
          />
          <span>{SITE_NAME.toLowerCase()}</span>
        </Link>
        {session ? (
          <nav aria-label="Main navigation" className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link
              to="/"
              className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-band-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              activeProps={{ className: "bg-band-foreground/10" }}
            >
              Boards
            </Link>
            <Link
              to="/looks"
              className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-band-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              activeProps={{ className: "bg-band-foreground/10" }}
            >
              Looks
            </Link>
          </nav>
        ) : null}
        {email ? <AccountControls email={email} /> : null}
      </div>
    </header>
  );
}
