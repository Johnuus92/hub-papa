"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Cpu, Users } from "lucide-react";
import VsComputer from "./VsComputer";
import VsFriend from "./VsFriend";

export default function ChessPage() {
  const params = useSearchParams();
  const router = useRouter();
  const open = params.get("partita");
  const tab = open || params.get("vista") === "amici" ? "amici" : "computer";
  const go = (q: string) => router.replace(`/giochi/scacchi${q}`, { scroll: false });

  return (
    <div className="page flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/giochi" className="flex items-center gap-1 text-[0.95em] text-muted hover:text-foreground"><ChevronLeft size={16} /> Giochi</Link>
          <h1 className="page-title">Scacchi</h1>
        </div>
        <div className="flex gap-2" role="tablist" data-tour="scacchi-schede">
          <button role="tab" aria-selected={tab === "computer"} className={`chip flex items-center gap-1.5 ${tab === "computer" ? "chip-active" : ""}`} onClick={() => go("")}><Cpu size={16} /> Contro il computer</button>
          <button role="tab" aria-selected={tab === "amici"} className={`chip flex items-center gap-1.5 ${tab === "amici" ? "chip-active" : ""}`} onClick={() => go("?vista=amici")}><Users size={16} /> Con un familiare</button>
        </div>
      </header>
      {tab === "computer" ? <VsComputer /> : <VsFriend open={open} setOpen={(id) => go(id ? `?partita=${id}` : "?vista=amici")} />}
    </div>
  );
}
