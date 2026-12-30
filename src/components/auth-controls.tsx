import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createUserAccount, signInUser, signOutUser } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";

function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm font-medium text-destructive">
      {message}
    </p>
  );
}

export function SignInControls({ returnTo = "/" }: { returnTo?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const createAccount = useServerFn(createUserAccount);
  const signIn = useServerFn(signInUser);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") await createAccount({ data: { email, password } });
      else await signIn({ data: { email, password } });
      await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
      await router.navigate({ to: returnTo });
      await router.invalidate();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-sm">
      <form onSubmit={submit} className="grid gap-3">
        <label className="grid gap-1 text-sm">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Password
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 rounded-md border border-input bg-background px-3"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy} className="h-12 px-6 text-base">
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 px-4"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
            }}
          >
            {mode === "signin" ? "Create account" : "Already have an account?"}
          </Button>
        </div>
      </form>
      <AuthError message={error} />
    </div>
  );
}

export function AccountControls({ email }: { email?: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const signOut = useServerFn(signOutUser);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="text-right">
      <div className="flex items-center gap-1">
        <span className="mr-1 hidden max-w-48 truncate text-sm font-medium sm:inline">
          {email ?? "Your account"}
        </span>
        <Button
          variant="ghost"
          className="h-10 px-3 hover:bg-card/50"
          onClick={async () => {
            try {
              await signOut();
              await queryClient.invalidateQueries({ queryKey: ["auth-user"] });
              await router.navigate({ to: "/" });
              await router.invalidate();
            } catch (failure) {
              setError(failure instanceof Error ? failure.message : "Sign-out failed.");
            }
          }}
        >
          Sign out
        </Button>
      </div>
      <AuthError message={error} />
    </div>
  );
}
