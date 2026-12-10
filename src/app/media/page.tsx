import { redirect } from "next/navigation";

/** Vecchio indirizzo: ora video e ascolto sono separati. */
export default function Page() {
  redirect("/video");
}
