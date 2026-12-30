import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createAccount, getCurrentUser, signIn, signOut } from "./auth.server";

const credentials = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(200),
});

export const getSignedInUser = createServerFn({ method: "GET" }).handler(() => getCurrentUser());
export const createUserAccount = createServerFn({ method: "POST" })
  .validator((input) => credentials.parse(input))
  .handler(({ data }) => createAccount(data.email, data.password));
export const signInUser = createServerFn({ method: "POST" })
  .validator((input) => credentials.parse(input))
  .handler(({ data }) => signIn(data.email, data.password));
export const signOutUser = createServerFn({ method: "POST" }).handler(() => signOut());
