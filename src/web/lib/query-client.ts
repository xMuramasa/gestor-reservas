import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import type { ApiError } from "./api.ts";

declare module "@tanstack/react-query" {
  interface Register {
    /** `call` never throws anything else. */
    defaultError: ApiError;
  }
}

export const ME_KEY = ["me"];

export function createQueryClient(): QueryClient {
  const leaveIfSignedOut = (error: ApiError) => {
    if (error.code === "UNAUTHENTICATED") queryClient.setQueryData(ME_KEY, null);
  };
  const refreshData = () =>
    queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: leaveIfSignedOut }),
    mutationCache: new MutationCache({
      // Awaited, so a dialog closes over a board that already shows the change.
      onSuccess: refreshData,
      onError: (error) => {
        leaveIfSignedOut(error);
        void refreshData();
      },
    }),
    defaultOptions: {
      // Without "always", requests wait silently while the browser thinks it is offline.
      queries: { retry: false, networkMode: "always" },
      mutations: { networkMode: "always" },
    },
  });
  return queryClient;
}
