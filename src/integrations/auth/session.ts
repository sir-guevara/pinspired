import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSignedInUser } from "@/lib/auth.functions";

export type AppUser = { id: string; email: string };

export function useAuthSession() {
  const loadUser = useServerFn(getSignedInUser);
  const query = useQuery({ queryKey: ["auth-user"], queryFn: loadUser, retry: false });
  return { session: query.data ?? null, isPending: query.isPending };
}
