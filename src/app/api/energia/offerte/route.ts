import { getOffers, sellerCost, type Service } from "@/lib/server/energy";
import { requireUser } from "@/lib/server/auth";
import { fail } from "@/lib/server/respond";

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    await requireUser(req);
    const q = new URL(req.url).searchParams;
    const service = (q.get("tipo") === "gas" ? "gas" : "luce") as Service;
    const use = Math.min(Math.max(Number(q.get("consumo")) || (service === "luce" ? 2700 : 1400), 50), 50_000);
    const { date, offers } = await getOffers(service);
    const ranked = offers
      .map((o) => ({ o, cost: sellerCost(o, use) }))
      .filter((x): x is { o: (typeof offers)[number]; cost: NonNullable<ReturnType<typeof sellerCost>> } => !!x.cost)
      .sort((a, b) => a.cost.annual - b.cost.annual);
    const pick = (pricing: "fisso" | "variabile") =>
      ranked
        .filter((x) => x.o.pricing === pricing)
        .slice(0, 5)
        .map(({ o, cost }) => ({
          code: o.code,
          name: o.name,
          site: o.site,
          url: o.url,
          annual: Math.round(cost.annual),
          unit: Number(cost.unit.toFixed(4)),
          fixed: Math.round(cost.fixed),
        }));
    return Response.json(
      { date, use, total: ranked.length, fisso: pick("fisso"), variabile: pick("variabile") },
      { headers: { "Cache-Control": "private, max-age=3600" } },
    );
  } catch (e) {
    return fail(e, 502);
  }
}
