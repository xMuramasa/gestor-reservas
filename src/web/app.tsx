import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { BoardPage } from "@/board/board-page.tsx";
import { AppHeader } from "@/components/app-header.tsx";
import { LoadError } from "@/components/load-error.tsx";
import { Toaster } from "@/components/ui/sonner.tsx";
import { useMe } from "@/hooks/use-session.ts";
import { useView } from "@/hooks/use-view.ts";
import { createQueryClient } from "@/lib/query-client.ts";
import { LogPage } from "@/log/log-page.tsx";
import { LoginPage } from "@/login/login-page.tsx";

function Pages() {
  const me = useMe();
  const view = useView();
  if (me.isLoadingError) {
    return (
      <main className="p-6">
        <LoadError title="No pudimos abrir la aplicación" error={me.error} onRetry={() => me.refetch()} />
      </main>
    );
  }
  if (me.data === undefined) return null;
  if (me.data === null) return <LoginPage />;

  // The log only exists for admins: anyone else who opens its link gets the board.
  const visible =
    me.data.role === "ADMIN" || view.page === "board"
      ? view
      : ({ page: "board", span: "day", date: null } as const);
  return (
    <>
      <AppHeader me={me.data} page={visible.page} />
      <main className="mx-auto max-w-[1680px] px-6 pt-4 pb-8 max-md:px-4 max-md:pt-3 max-md:pb-28">
        {visible.page === "log" ? <LogPage /> : <BoardPage me={me.data} view={visible} />}
      </main>
    </>
  );
}

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <Pages />
      {/* On phones it sits above the fixed action bar. */}
      <Toaster position="bottom-right" mobileOffset={{ bottom: 84 }} />
    </QueryClientProvider>
  );
}
