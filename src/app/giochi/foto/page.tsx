import { redirect } from "next/navigation";

// il vecchio «Indovina il luogo» è diventato «Dove e quando»
export default function Page() {
  redirect("/giochi/dove");
}
