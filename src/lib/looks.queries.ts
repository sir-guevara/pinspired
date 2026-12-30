import { queryOptions } from "@tanstack/react-query";
import { getLook, listLooks } from "./looks.functions";

export const looksQuery = (userId: string) =>
  queryOptions({ queryKey: ["looks", userId], queryFn: () => listLooks(), retry: 1 });

export const lookQuery = (userId: string, lookId: string) =>
  queryOptions({
    queryKey: ["look", userId, lookId],
    queryFn: () => getLook({ data: { lookId } }),
    retry: 1,
  });
