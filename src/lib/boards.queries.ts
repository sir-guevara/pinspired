import { queryOptions } from "@tanstack/react-query";
import { getBoard, listBoards } from "./boards.functions";

// Keys carry the user id so one account never sees another's cached boards.
export const boardsQuery = (userId: string) =>
  queryOptions({ queryKey: ["boards", userId], queryFn: () => listBoards(), retry: 1 });

export const boardQuery = (userId: string, boardId: string) =>
  queryOptions({
    queryKey: ["board", userId, boardId],
    queryFn: () => getBoard({ data: { boardId } }),
    retry: 1,
  });
