// ДОДАНО 06.12.2026 (ТЗ Павла «прибрати сміття зі статистики»): чи існує шлях на
// сайті. Домен раніше належав іншому магазину, і роботи досі ходять за його
// старими посиланнями (/kuhonnaya_moyka_….html, /bosch_….html) — сайт віддає 404,
// а page_view писався в аналітику як «сесія». Тепер /api/track такі перегляди
// не записує. Ту саму логіку (спрощено) повторює SQL-функція
// public.is_junk_path — нею фільтруються старі записи у звітах.
import { categories, getProductBySlug } from "@/lib/products";
import { getArticle } from "@/lib/articles";

const STATIC_PAGES = new Set([
  "/",
  "/catalog",
  "/about",
  "/contacts",
  "/delivery",
  "/faq",
  "/privacy",
  "/returns",
  "/terms",
  "/sale",
  "/search",
  "/porady",
  "/order/success",
  "/order/failed",
  "/landing/blender",
]);

const dec = (s: string) => {
  try {
    return dec(s);
  } catch {
    return s;
  }
};

export function isKnownSitePath(raw: string): boolean {
  const path = (raw.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  if (STATIC_PAGES.has(path)) return true;
  let m = path.match(/^\/category\/([^/]+)$/);
  if (m) return categories.some((c) => c.slug === dec(m![1]));
  m = path.match(/^\/product\/([^/]+)$/);
  if (m) return !!getProductBySlug(dec(m[1]));
  m = path.match(/^\/porady\/([^/]+)$/);
  if (m) return !!getArticle(dec(m[1]));
  if (/^\/pay\/[^/]+$/.test(path)) return true;
  return false;
}
