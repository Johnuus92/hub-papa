import { requireSignedIn, userClient } from "@/lib/server/auth";
import { bringChange, bringItems, translator, withSession, type BringLink, type BringOp } from "@/lib/server/bring";
import { keyOf, planSync, uuidOf, type HubRow } from "@/lib/bring-sync";
import { guessCategory } from "@/lib/shopping/categorie";
import { fail } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

interface Op {
  op: "remove" | "spec";
  uuid: string;
  text: string;
  qty?: string;
}


/**
 * Sincronizza una lista dell'hub con la lista Bring collegata, nei due sensi.
 * Per ogni articolo si ricorda l'ultimo stato visto su Bring (bring_state): così si capisce
 * chi ha cambiato cosa. Se cambiano tutti e due, vince Bring. Le cancellazioni fatte
 * nell'hub arrivano come «ops», perché dopo non resta traccia dell'articolo.
 */
export async function POST(req: Request) {
  try {
    const u = await requireSignedIn(req);
    const body = (await req.json()) as { list?: string; ops?: Op[] };
    const list = String(body.list ?? "").slice(0, 64);
    const db = userClient(u);
    const { data: link } = await db.from("bring_links").select("*").eq("list_id", list).maybeSingle<BringLink>();
    if (!link) return Response.json({ linked: false });

    const result = await withSession(db, link, async (s) => {
      const t = await translator(link.locale ?? "it-IT");
      const changes: { itemId: string; spec: string; uuid: string; operation: BringOp }[] = [];

      // 1. cancellazioni e quantità cambiate nell'hub (col nome esatto che ha l'articolo su Bring)
      const ops = (body.ops ?? []).slice(0, 100).filter((o) => o?.uuid && typeof o.text === "string");
      const before = ops.length ? await bringItems(s, link.bring_list) : null;
      const known = new Map([...(before?.purchase ?? []), ...(before?.recently ?? [])].map((b) => [keyOf(b), b.itemId]));
      for (const o of ops) {
        const itemId = known.get(o.uuid) ?? (o.uuid.startsWith("id:") ? o.uuid.slice(3) : t.toBring(o.text));
        changes.push({ itemId, spec: String(o.qty ?? ""), uuid: uuidOf(o.uuid), operation: o.op === "remove" ? "REMOVE" : "TO_PURCHASE" });
      }
      if (changes.length) {
        await bringChange(s, link.bring_list, changes);
        changes.length = 0;
      }

      // 2. confronto
      const remote = await bringItems(s, link.bring_list);
      const { data: rows, error } = await db.from("hub_list_items").select("id,text,qty,done,bring_uuid,bring_state").eq("list_id", list);
      if (error) throw new Error(error.message);
      const { changes: more, updates, deletes, inserts: news } = planSync((rows ?? []) as HubRow[], remote, t);
      changes.push(...more);
      const inserts = news.map((x) => ({ list_id: list, ...x, category: guessCategory(x.text), done: false, added_by: "Bring" }));
      await bringChange(s, link.bring_list, changes);
      if (inserts.length) {
        const r = await db.from("hub_list_items").upsert(inserts, { onConflict: "list_id,bring_uuid", ignoreDuplicates: true });
        if (r.error) throw new Error(r.error.message);
      }
      for (const x of updates) await db.from("hub_list_items").update(x.patch).eq("id", x.id);
      if (deletes.length) await db.from("hub_list_items").delete().in("id", deletes);
      await db.from("bring_links").update({ synced_at: new Date().toISOString() }).eq("list_id", list);
      return { pushed: changes.length, added: inserts.length, updated: updates.length, removed: deletes.length };
    });
    return Response.json({ linked: true, ...result });
  } catch (e) {
    return fail(e, 502);
  }
}
