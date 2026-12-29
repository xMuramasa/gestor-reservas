import { XIcon } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Popover, PopoverAnchor, PopoverContent, PopoverTitle } from "@/components/ui/popover.tsx";
import { useIsPhone } from "@/hooks/use-is-phone.ts";

interface DetailsSurfaceProps {
  title: string;
  badge: ReactNode;
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}

/** Next to the bar on a computer, and a bottom sheet on a phone. */
export function DetailsSurface({ title, badge, anchor, onClose, children }: DetailsSurfaceProps) {
  const isPhone = useIsPhone();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const anchorRef = useRef(anchor);

  const onOpenChange = (open: boolean) => !open && onClose();
  // The first control may cancel the booking, so the focus starts on the title.
  const focusTitle = (event: Event) => {
    event.preventDefault();
    titleRef.current?.focus();
  };

  if (isPhone) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusTitle}>
          <DialogHeader>
            <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none wrap-anywhere">
              {title}
            </DialogTitle>
            {badge}
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open modal onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-labelledby={titleId}
        onOpenAutoFocus={focusTitle}
        className="max-h-(--radix-popover-content-available-height) w-85 gap-3 overflow-y-auto p-4"
      >
        <div className="grid justify-items-start gap-1.5 pr-9">
          <PopoverTitle className="text-base leading-tight font-semibold">
            <h2 id={titleId} ref={titleRef} tabIndex={-1} className="outline-none wrap-anywhere">
              {title}
            </h2>
          </PopoverTitle>
          {badge}
        </div>
        {children}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          className="absolute top-2 right-2"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </Button>
      </PopoverContent>
    </Popover>
  );
}
