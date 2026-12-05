"use client";

import * as Primitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";

export function Dialog({ title, children, onClose, wide = false }: {
  title: string; children: ReactNode; onClose: () => void; wide?: boolean;
}) {
  const previousFocus = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  return <Primitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
    <Primitive.Portal>
      <Primitive.Overlay className="dialog-overlay"/>
      <Primitive.Content ref={content} className={wide ? "dialog dialog-wide" : "dialog"} aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          const initialFocus = content.current?.querySelector<HTMLElement>("[data-initial-focus]");
          if (initialFocus) { event.preventDefault(); initialFocus.focus(); }
        }}
        onCloseAutoFocus={(event) => {
          if (previousFocus.current?.isConnected) { event.preventDefault(); previousFocus.current.focus(); }
        }}>
        <div className="dialog-body">
          <div className="dialog-heading">
            <Primitive.Title>{title}</Primitive.Title>
            <Primitive.Close className="icon-button" aria-label="Close dialog"><X size={18}/></Primitive.Close>
          </div>
          {children}
        </div>
      </Primitive.Content>
    </Primitive.Portal>
  </Primitive.Root>;
}
