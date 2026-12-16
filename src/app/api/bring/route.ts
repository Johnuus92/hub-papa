import { requireSignedIn, userClient } from "@/lib/server/auth";
import { encrypt } from "@/lib/server/crypto";
import { bringLists, bringLogin, listLocale } from "@/lib/server/bring";
import { fail, param } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** Stato del collegamento a Bring di una lista dell'hub. */
export async function GET(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const list = param(req, "list", 64);
    const { data } = await userClient(u).from("bring_links").select("bring_name,email,synced_at").eq("list_id", list).maybeSingle();
    return Response.json(data ? { linked: true, name: data.bring_name, email: data.email, syncedAt: data.synced_at } : { linked: false });
  } catch (e) {
    return fail(e, 400);
  }
}

/**
 * Collega una lista dell'hub a una lista Bring.
 * Senza bringList restituisce le liste dell'account (per sceglierla); con bringList salva il collegamento.
 */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const b = (await req.json()) as { list?: string; email?: string; password?: string; bringList?: string };
    const list = String(b.list ?? "").slice(0, 64);
    const email = String(b.email ?? "").trim().slice(0, 200);
    const password = String(b.password ?? "").slice(0, 200);
    if (!list || !email || !password) throw new Error("Inserisci email e password dell'account Bring");
    const s = await bringLogin(email, password);
    const lists = await bringLists(s);
    if (!b.bringList) return Response.json({ lists });
    const chosen = lists.find((l) => l.uuid === b.bringList);
    if (!chosen) throw new Error("Lista Bring non trovata");
    const locale = await listLocale(s, chosen.uuid);
    const db = userClient(u);
    const { error } = await db.from("bring_links").upsert({
      list_id: list,
      bring_list: chosen.uuid,
      bring_name: chosen.name,
      email,
      password_enc: encrypt(password),
      session_enc: encrypt(JSON.stringify(s)),
      locale,
      linked_by: u.id,
      synced_at: null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    // si riparte da zero: al primo giro gli articoli vengono abbinati per nome
    await db.from("hub_list_items").update({ bring_uuid: null, bring_state: null }).eq("list_id", list);
    return Response.json({ linked: true, name: chosen.name });
  } catch (e) {
    return fail(e, 400);
  }
}

/** Scollega (le due liste restano come sono). */
export async function DELETE(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const list = param(req, "list", 64);
    const db = userClient(u);
    await db.from("bring_links").delete().eq("list_id", list);
    await db.from("hub_list_items").update({ bring_uuid: null, bring_state: null }).eq("list_id", list);
    return Response.json({ linked: false });
  } catch (e) {
    return fail(e, 400);
  }
}
