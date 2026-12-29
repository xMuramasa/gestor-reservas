import { ChartGanttIcon, ListIcon, LogOutIcon, PackageIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useSignOut } from "@/hooks/use-session.ts";
import type { Me } from "@/lib/api.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatView, type View } from "@/lib/view.ts";

const PAGES = [
  {
    page: "board",
    href: formatView({ page: "board", span: "day", date: null }),
    label: "Tablero",
    icon: ChartGanttIcon,
  },
  { page: "items", href: formatView({ page: "items" }), label: "Ítems", icon: PackageIcon },
  { page: "log", href: formatView({ page: "log" }), label: "Registro", icon: ListIcon },
] as const;

export function AppHeader({ me, page }: { me: Me; page: View["page"] }) {
  const signOut = useSignOut();
  const isAdmin = me.role === "ADMIN";
  return (
    <header className="flex items-center gap-x-6 gap-y-2 border-b px-6 py-2.5 max-md:flex-wrap max-md:px-4 max-md:py-2">
      <span className="text-base font-semibold tracking-tight whitespace-nowrap">Gestor de reservas</span>
      <nav aria-label="Principal" className="flex gap-1 max-md:order-last max-md:w-full">
        {PAGES.filter(({ page: target }) => isAdmin || target !== "log").map(
          ({ page: target, href, label, icon: Icon }) => (
            <a
              key={target}
              href={href}
              aria-current={target === page ? "page" : undefined}
              className="flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-neutral-600 outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:bg-accent aria-[current]:font-semibold aria-[current]:text-foreground max-md:h-11 max-md:flex-1 pointer-coarse:h-11 [&>svg]:size-4"
            >
              {label}
              <Icon aria-hidden />
            </a>
          ),
        )}
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-2">
        <span className="truncate">{me.username}</span>
        {isAdmin && (
          <Badge variant="outline" className="rounded-md border-input font-normal">
            Administrador
          </Badge>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Salir"
          title="Salir"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate(undefined, { onError: (error) => toast.error(errorMessage(error)) })}
        >
          <LogOutIcon aria-hidden />
        </Button>
      </div>
    </header>
  );
}
