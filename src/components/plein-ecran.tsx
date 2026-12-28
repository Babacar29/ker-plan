"use client";

import type { ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPortal, DialogTitle } from "@/components/ui/dialog";

/** Fenêtre modale qui couvre toute la page. Se ferme avec le bouton ou la touche Échap. */
export function PleinEcran({
  ouvert,
  onFermer,
  titre,
  detail,
  actions,
  children,
}: {
  ouvert: boolean;
  onFermer: () => void;
  titre: string;
  detail?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog open={ouvert} onOpenChange={(o) => !o && onFermer()}>
      <DialogPortal>
        <DialogPrimitive.Popup className="fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none">
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <DialogTitle className="truncate text-[17px] font-semibold">{titre}</DialogTitle>
              {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <DialogPrimitive.Close render={<Button variant="outline" size="sm" />}>
                <Minimize2 /> <span>Quitter<span className="max-sm:hidden"> le plein écran</span></span>
              </DialogPrimitive.Close>
            </div>
          </header>
          <div className="min-h-0 flex-1">{children}</div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
