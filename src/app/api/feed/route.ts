import { NextResponse } from "next/server";
import { getAllProducts, getWeightKg } from "@/lib/products";

// Товарний фід для Meta Commerce Manager / Google Merchant Center.
// URL: /api/feed — вставити його в Commerce Manager як "Feed URL"
// (розклад оновлення можна виставити на щоденний).
//
// У фід потрапляють ТІЛЬКИ товари з реальним фото (поле `image`) —
// emoji-заглушка не є валідним image_link для каталогу. Як тільки
// у нового товару з'явиться реальне фото (поле `image` в products.json),
// він автоматично з'явиться у фіді без правок цього файлу.

const SITE_URL = "https://www.multi-market.com.ua";

// Google Product Taxonomy IDs (перевірено по taxonomy-with-ids.en-US.txt, 04.11.2026).
// Спершу точний мапінг по id товару, інакше — по нашій категорії.
const GPC_BY_CATEGORY: Record<string, number> = {
  home: 536, // Home & Garden
  garden: 689, // Home & Garden > Lawn & Garden
  pets: 2, // Animals & Pet Supplies > Pet Supplies
  blackout: 1436, // Home & Garden > Lighting > Emergency Lighting
};
const GPC_BY_ID: Record<string, number> = {
  h02: 4636, // Lighting > Lamps
  h07: 505826, // Lighting > Night Lights & Ambient Lighting
  h13: 338, // Hardware > Tools > Flashlights & Headlamps
  g03: 4201, // Watering & Irrigation > Garden Hose Spray Nozzles
  g05: 717, // Outdoor Living > Hammocks
  g09: 7400, // Lighting > Landscape Pathway Lighting
  g10: 7400,
  g11: 7400,
  g17: 7400,
  g18: 7400,
  g13: 1017, // Food & Beverage Carriers > Coolers
  p01: 6383, // Pet Grooming Supplies
  p22: 6385, // Pet Grooming Supplies > Pet Combs & Brushes
  tt06: 594, // Home & Garden > Lighting
  tt07: 4971, // Bathroom Accessories > Soap & Lotion Dispensers
  bk06: 338, // Flashlights & Headlamps
  bk08: 338,
  bk29: 505295, // Electronics > ... > Power > Power Adapters & Chargers
  bk32: 1015, // Kitchen Appliances > Portable Cooking Stoves
};

// Важкі товари (> 2 кг): доставка НП по Україні до 10 кг — 135₴ (тарифи з 13.04.2026).
// Важкість визначається автоматично за вагою (weightKg / specs["Вага"]);
// HEAVY_IDS — лише для товарів, у яких вага ще не вказана.
// Решта бере тариф з налаштувань Merchant Center: 90₴, безкоштовно від 2000₴.
// Item-level shipping перекриває налаштування акаунта, тому для товарів
// від 2000₴ нічого не задаємо — спрацює безкоштовна доставка з акаунта.
const HEAVY_IDS = new Set(["g20", "h24", "bk32", "p11"]);
const HEAVY_SHIPPING_UAH = 135;
const FREE_SHIPPING_FROM = 2000;

// Автоматична категорія за назвою для нових товарів (щоб не дописувати id вручну).
function gpcByName(name: string): number | undefined {
  // Визначаємо за тим, ЩО це за товар (перше слово назви), а не за згадками функцій.
  const n = name.toLowerCase().trim();
  if (/^(магнітний\s+)?(повербанк|павербанк)/.test(n)) return 505295; // Power Adapters & Chargers
  if (/^(акумуляторний\s+|налобний\s+)?ліхтар/.test(n)) return 338; // Flashlights & Headlamps
  if (/^зарядна\s+станція/.test(n)) return 505295; // портативна станція – як повербанки (Power Adapters & Chargers)
  return undefined;
}

// Текстові категорії для Meta Commerce Manager (як було).
const FB_CATEGORY_MAP: Record<string, string> = {
  home: "Home & Garden",
  garden: "Home & Garden > Lawn & Garden",
  pets: "Animals & Pet Supplies",
  blackout: "Home & Garden > Lighting > Emergency Lighting",
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ==================== Повніший опис і атрибути для Merchant Center (06.12.2026) ====================
// Merchant Center просив «додати в опис деталі, які шукають покупці» (колір тощо),
// а Gemini / AI-режим Google і асистент у Chrome відповідають саме з атрибутів фіда.
// Опис = короткий опис + повний опис + склад набору + характеристики (без цін і
// розмітки). Колір — доступні кольори (до 3). Характеристики — ще й окремо в
// g:product_detail. Ціни, назви й доступність не змінюються.
type FeedProduct = ReturnType<typeof getAllProducts>[number] & {
  colors?: { name: string; soldOut?: boolean }[];
  specs?: Record<string, string>;
  bundleItems?: { id: string; qty: number; label: string }[];
};
const plain = (t: unknown) =>
  String(t ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
function feedDescription(p: FeedProduct): string {
  const parts: string[] = [];
  const short = plain(p.shortDesc);
  const full = plain(p.description);
  if (short) parts.push(/[.!?…]$/.test(short) ? short : short + ".");
  if (full && full !== short) parts.push(full);
  if (p.bundleItems?.length) {
    parts.push("Склад набору: " + p.bundleItems.map((b) => `${plain(b.label)}${b.qty > 1 ? ` × ${b.qty}` : ""}`).join("; ") + ".");
  }
  const specs = Object.entries(p.specs ?? {}).filter(([k, v]) => plain(k) && plain(v));
  if (specs.length) parts.push("Характеристики: " + specs.map(([k, v]) => `${plain(k)}: ${plain(v)}`).join("; ") + ".");
  const text = parts.join(" ");
  return text.length > 4900 ? text.slice(0, 4897).replace(/\s+\S*$/, "") + "…" : text;
}
function feedColor(p: FeedProduct): string | null {
  const names = [...new Set((p.colors ?? []).filter((c) => !c.soldOut).map((c) => plain(c.name)).filter(Boolean))];
  return names.length ? names.slice(0, 3).join("/") : null;
}
function feedDetails(p: FeedProduct): string {
  return Object.entries(p.specs ?? {})
    .filter(([k, v]) => plain(k) && plain(v))
    .slice(0, 30)
    .map(
      ([k, v]) => `
      <g:product_detail>
        <g:section_name>Характеристики</g:section_name>
        <g:attribute_name>${escapeXml(plain(k).slice(0, 140))}</g:attribute_name>
        <g:attribute_value>${escapeXml(plain(v).slice(0, 1000))}</g:attribute_value>
      </g:product_detail>`,
    )
    .join("");
}

export async function GET() {
  const products = getAllProducts().filter((p) => !!p.image);

  const items = products
    .map((p) => {
      const link = p.externalLanding
        ? `${SITE_URL}${p.externalLanding}`
        : `${SITE_URL}/product/${p.slug}`;
      const image = `${SITE_URL}${p.image}`;
      const gpc =
        GPC_BY_ID[p.id] ?? gpcByName(p.name) ?? GPC_BY_CATEGORY[p.category] ?? 536;
      const fbCategory =
        p.id === "bk32"
          ? "Home & Garden > Kitchen & Dining > Kitchen Appliances"
          : FB_CATEGORY_MAP[p.category] || "Home & Garden";
      // Ціна = реальна ціна продажу (як у JSON-LD на сторінці). oldPrice не
      // передаємо як sale: «стара» ціна фактично не діяла, а Merchant Center
      // вимагає, щоб звичайна ціна була реальною (misrepresentation).
      const weight = getWeightKg(p);
      const isHeavy = weight !== null ? weight > 2 : HEAVY_IDS.has(p.id);
      const weightTag =
        weight !== null
          ? `      <g:shipping_weight>${Math.round(weight * 1000)} g</g:shipping_weight>\n`
          : "";
      const shippingBlock =
        isHeavy && p.price < FREE_SHIPPING_FROM
          ? `      <g:shipping>
        <g:country>UA</g:country>
        <g:service>Нова Пошта</g:service>
        <g:price>${HEAVY_SHIPPING_UAH} UAH</g:price>
      </g:shipping>\n`
          : "";
      const availability = p.inStock === false ? "out of stock" : "in stock";

      return `
    <item>
      <g:id>${p.id}</g:id>
      <title>${escapeXml(p.name)}</title>
      <description>${escapeXml(feedDescription(p as FeedProduct) || p.shortDesc || p.description)}</description>
      <link>${link}</link>
      <g:image_link>${image}</g:image_link>
      <g:availability>${availability}</g:availability>
      <g:price>${p.price} UAH</g:price>
      <g:condition>new</g:condition>${p.bundleItems?.length ? "\n      <g:is_bundle>yes</g:is_bundle>" : ""}
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>${gpc}</g:google_product_category>
      <g:product_type>${escapeXml(p.bundleItems?.length ? `${p.categoryName} > Набори` : p.categoryName)}</g:product_type>${feedColor(p as FeedProduct) ? `\n      <g:color>${escapeXml(feedColor(p as FeedProduct)!)}</g:color>` : ""}${feedDetails(p as FeedProduct)}
      <g:fb_product_category>${escapeXml(fbCategory)}</g:fb_product_category>
${weightTag}${shippingBlock}    </item>`;
    })
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Multimarket — товарний фід</title>
<link>${SITE_URL}</link>
<description>Product feed для Meta Commerce Manager / Google Merchant Center</description>${items}
</channel>
</rss>
`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}
