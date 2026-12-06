// ==================== Автовідправка змінених сторінок в IndexNow ====================
// Запускається GitHub Action'ом (.github/workflows/indexnow.yml) після кожного
// пушу в main, що змінює каталог, гайди категорій або статті.
// 1) Чекає, поки Vercel задеплоїть саме цей коміт (/api/version).
// 2) Порівнює products.json / category-guides.json / articles.json між
//    попереднім і новим комітом і збирає адреси змінених сторінок:
//    товар (новий, змінений, прихований/повернутий), його категорія, змінені
//    гайди категорій і статті.
// 3) Надсилає список в IndexNow (Bing, Copilot, Yandex, Seznam…). ChatGPT шукає
//    через Bing, тож швидка переіндексація там = свіжі відповіді в ChatGPT.
// Сайт цей скрипт ніяк не змінює; будь-яка помилка лише логується.
//
// Ручний запуск: node scripts/indexnow-changed.mjs <before_sha> <after_sha>
import { execFileSync } from "node:child_process";

const SITE = "https://www.multi-market.com.ua";
const KEY = "af0617557d7e4f9cb8939a26ff7cb4f0"; // public/af0617557d7e4f9cb8939a26ff7cb4f0.txt
const [before, after] = process.argv.slice(2);
const log = (...a) => console.log("[indexnow]", ...a);

function readAt(sha, path) {
  if (!sha || /^0+$/.test(sha)) return null;
  try {
    return JSON.parse(execFileSync("git", ["show", `${sha}:${path}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  } catch {
    return null;
  }
}

function changedProducts(oldList, newList) {
  const urls = new Set();
  const oldMap = new Map((oldList ?? []).map((p) => [p.id, p]));
  for (const p of newList ?? []) {
    const o = oldMap.get(p.id);
    if (!o || JSON.stringify(o) !== JSON.stringify(p)) {
      urls.add(`/product/${p.slug}`);
      if (p.category) urls.add(`/category/${p.category}`);
      if (o && o.slug !== p.slug) urls.add(`/product/${o.slug}`);
    }
  }
  // товар зник з каталогу — повідомляємо, щоб пошуковик перевірив адресу (404/301)
  const newIds = new Set((newList ?? []).map((p) => p.id));
  for (const o of oldList ?? []) if (!newIds.has(o.id)) urls.add(`/product/${o.slug}`);
  return urls;
}

function changedGuides(oldG, newG) {
  const urls = new Set();
  for (const slug of new Set([...Object.keys(oldG ?? {}), ...Object.keys(newG ?? {})])) {
    if (JSON.stringify(oldG?.[slug]) !== JSON.stringify(newG?.[slug])) urls.add(`/category/${slug}`);
  }
  return urls;
}

function changedArticles(oldA, newA) {
  const urls = new Set();
  const oldMap = new Map((oldA ?? []).map((a) => [a.slug, a]));
  for (const a of newA ?? []) {
    if (JSON.stringify(oldMap.get(a.slug)) !== JSON.stringify(a)) {
      urls.add(`/porady/${a.slug}`);
      urls.add("/porady");
    }
  }
  return urls;
}

async function waitForDeploy(sha, timeoutMs = 15 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${SITE}/api/version?t=${Date.now()}`, { cache: "no-store" });
      const v = await r.json();
      if (v?.commit === sha) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 20000));
  }
  return false;
}

async function main() {
  if (!after) return log("потрібні before і after SHA");
  const paths = new Set();
  for (const u of changedProducts(readAt(before, "src/data/products.json"), readAt(after, "src/data/products.json"))) paths.add(u);
  for (const u of changedGuides(readAt(before, "src/data/category-guides.json"), readAt(after, "src/data/category-guides.json"))) paths.add(u);
  for (const u of changedArticles(readAt(before, "src/data/articles.json"), readAt(after, "src/data/articles.json"))) paths.add(u);
  if (!readAt(before, "src/data/products.json")) return log("немає попереднього коміту для порівняння — пропускаю");
  if (paths.size === 0) return log("змінених сторінок немає");

  const urlList = [...paths].map((p) => SITE + p).slice(0, 10000);
  log(`змінено сторінок: ${urlList.length}`);
  urlList.forEach((u) => log("  " + u));

  if (process.env.INDEXNOW_DRY_RUN === "1") return log("DRY RUN — не надсилаю");
  if (!(await waitForDeploy(after))) log("⚠️ не дочекався деплою цього коміту за 15 хв — надсилаю все одно");

  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "www.multi-market.com.ua", key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
  });
  log(`IndexNow відповів ${r.status} ${r.statusText}`);
}

main().catch((e) => log("помилка:", e?.message || e));
