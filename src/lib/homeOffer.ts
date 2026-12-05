// ДОДАНО 05.12.2026 (ТЗ Павла, п.6): числа для офера головного банера рахуються з
// products.json під час збірки — не вписуються руками. Сховали товар, що давав
// число, — при наступній збірці число перерахується саме.
import { getAllProducts } from "@/lib/products";

const visible = getAllProducts();
const ny = visible.filter((p) => p.category === "newyear");
const bk = visible.filter((p) => p.category === "blackout");

const minOrNull = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
const maxOrNull = (xs: number[]) => (xs.length ? Math.max(...xs) : null);

/** {A} — найнижча ціна видимої новорічної гірлянди. */
export const NY_GARLAND_FROM = minOrNull(ny.filter((p) => /гірлянд/i.test(p.name)).map((p) => p.price));

/** {B} — найбільша знижка від oldPrice серед видимих новорічних, округлена вниз. */
export const NY_MAX_DISCOUNT = maxOrNull(
  ny.filter((p) => p.oldPrice && p.oldPrice > p.price).map((p) => Math.floor(((p.oldPrice! - p.price) / p.oldPrice!) * 100))
);

/** {C} — найнижча ціна видимої лампи E27 у «Блекауті». */
export const BK_E27_LAMP_FROM = minOrNull(bk.filter((p) => /лампа/i.test(p.name) && /E27/.test(p.name)).map((p) => p.price));

// Ємність із назви: «50 000 mAh», «30 000 / 36 000 мА·год», «8000mAh».
function capacitiesMah(name: string): number[] {
  const out: number[] = [];
  const re = /(?:^|[^\d])(\d{1,3}(?:[\s  ]\d{3})+|\d{4,6})\s*(?:mAh|мА·год|мАг|mah)/gi;
  // «30 000 / 36 000 мА·год» — перше число стоїть без одиниці, тож беремо всі числа з групи
  const group = /((?:\d{1,3}(?:[\s  ]\d{3})+|\d{4,6})(?:\s*\/\s*(?:\d{1,3}(?:[\s  ]\d{3})+|\d{4,6}))*)\s*(?:mAh|мА·год|мАг)/gi;
  let m: RegExpExecArray | null;
  while ((m = group.exec(name))) for (const n of m[1].split("/")) out.push(Number(n.replace(/\D/g, "")));
  if (!out.length) while ((m = re.exec(name))) out.push(Number(m[1].replace(/\D/g, "")));
  return out.filter((n) => n >= 1000 && n <= 200000);
}

const bkMaxMah = maxOrNull(bk.filter((p) => /повербанк/i.test(p.name)).flatMap((p) => capacitiesMah(p.name)));

/** {D} — найбільша ємність видимого повербанка у «Блекауті», формат «50 000». */
export const BK_POWERBANK_MAX = bkMaxMah ? bkMaxMah.toLocaleString("uk-UA").replace(/[\s  ]/g, " ") : null;
