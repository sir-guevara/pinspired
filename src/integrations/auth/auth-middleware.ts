import { createMiddleware } from "@tanstack/react-start";
import { getCurrentUser } from "@/lib/auth.server";

export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return next({ context: { userId: user.id, userEmail: user.email } });
});
