import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ApiError, call, client, type Me } from "@/lib/api.ts";
import { ME_KEY } from "@/lib/query-client.ts";

/** The signed-in person, or null when nobody is. */
export const useMe = () =>
  useQuery({
    queryKey: ME_KEY,
    queryFn: (): Promise<Me | null> =>
      call(client.me.$get()).catch((error: ApiError) => {
        if (error.code === "UNAUTHENTICATED") return null;
        throw error;
      }),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Signs in with an existing username, or creates it first. */
export function useSignIn(endpoint: "session" | "users") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (username: string) => call<Me>(client[endpoint].$post({ json: { username } })),
    onSuccess: (me) => {
      // Nothing the previous person loaded may show up for the next one.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
      queryClient.setQueryData(ME_KEY, me);
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => call(client.session.$delete()),
    onSuccess: () => queryClient.setQueryData(ME_KEY, null),
  });
}
