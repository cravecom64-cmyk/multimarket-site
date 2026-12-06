import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { variantLabel } from "@/lib/products";
import { getSiteSummary, getTopProducts, kyivToday, addDays, fmtDay, formatUAH as fmtUAHStat, pctDelta, CLEAN_DATA_FROM, getSiteSources, SOURCE_LABELS, type SourceStat } from "@/lib/siteStats";
import * as cheerio from "cheerio";
import productsData from "@/data/products.json";
import { discountedUnitPrice, FULL_PAY_DISCOUNT } from "@/lib/checkout";

// ==================== Щоденний моніторинг постачальників ====================
// Запит Павла (07-08.10.2026): "нам нужна какая то система для отслеживания
// цен у поставщика и наличия что бы был постояный мониторинг" — приводом
// стало те, що й Фантом, і Aveopt показували g12 (кемпінгова лампа BL-588)
// "в наявності" у Supabase ще з 20-24.08.2026, хоча на живих сайтах
// постачальників товару вже понад місяць не було — мало не зірвало реальне
// оплачене замовлення Христини.
//
// Запускається Vercel Cron Jobs (vercel.json) — працює повністю окремо від
// Клода, жодних токенів/лімітів Клода тут не задіяно.
// ⚠️ DST: Vercel cron завжди в UTC, автоматично під літній/зимовий час не
// підлаштовується. Щоб час спрацювання в Києві лишався ~7:00 — "schedule"
// у vercel.json треба вручну перемикати двічі на рік:
//   - літній час (UTC+3, прибл. кінець березня — кінець жовтня): "0 4 * * *"
//   - зимовий час (UTC+2, прибл. кінець жовтня — кінець березня): "0 5 * * *"
// Поточне значення виставлено під зимовий час (з 29.10.2026, після переходу
// на зимовий час 25.10.2026) — "0 5 * * *".
//
// Обсяг навмисно обмежений ТІЛЬКИ товарами, які реально показані на сайті
// (isHidden !== true у products.json) — сезонні/приховані товари (вентилятори,
// кондиціонер і т.д., див. запис 08.10.2026 в документі проекту) не
// перевіряються: немає сенсу дьоргати сайти постачальників заради товару,
// якого й так немає на вітрині, і це тримає кількість запитів під контролем
// по мірі зростання каталогу (прохання Павла).
//
// Для кожного товару з Supabase product_suppliers читається сторінка
// постачальника (звичайний fetch, без headless-браузера) і парситься cheerio
// за правилами, підібраними вручну під кожну платформу (перевірено 07.10.2026
// через Chrome-девтулз на реальних сторінках):
//   - Aveopt і Фантом — WooCommerce: `.summary .stock` / `.summary .price`
//   - HUGO — маркетплейс Prom.ua: клас `b-product-data__item_type_*` для
//     наявності, `.b-product-cost__price` для ціни
//   - Тану Опт (od.tanu.ua) — платформа Хорошоп: `.product-header__availability`
//     і `.product-price`
// Результат пишеться назад у product_suppliers (price/in_stock/checked_at),
// а якщо щось змінилось (товар зник/зʼявився, чи ціна стрибнула більш ніж на
// 3%) — летить одне зведене повідомлення в той самий Telegram-канал, куди
// приходять сповіщення про замовлення (той самий TELEGRAM_BOT_TOKEN/
// TELEGRAM_CHAT_ID, що й у /api/order).
//
// ОНОВЛЕННЯ 08.10.2026 (перший реальний прогін, 125 товарів):
// 1) Павлу незрозумілі внутрішні коди товарів (bk02, g18...) у звіті —
//    тепер у звіті показується назва товару з products.json, код лишається
//    в дужках для довідки/пошуку в адмінці.
// 2) od.tanu.ua і phantom-drop.com.ua систематично (майже 100% товарів цих
//    двох постачальників) повертали "не знайдено блок наявності", хоча
//    та сама сторінка, відкрита звичайним браузером (fetch() з вкладки
//    Chrome, без кук), містить потрібний HTML і текст без проблем. Це НЕ
//    помилка верстки/селектора — дуже схоже на бот-захист, який віддає інший
//    (урізаний/challenge) контент дата-центровим IP (Vercel serverless), а
//    не звичайним відвідувачам. HUGO і Aveopt такої проблеми не мають.
//    Додано діагностику в fetchSupplierStatus: якщо шуканий блок не
//    знайдено, перевіряється, чи є в отриманому HTML взагалі слово
//    "наявність" — якщо немає, це явна ознака бот-захисту, а не зламаної
//    верстки. Звіт про збої тепер згрупований по постачальнику (кількість +
//    приклад причини), а не плаский список з дублями кодів товарів.
// 3) "Закінчився" + "Зміна ціни" для одного й того ж товару/постачальника
//    в одному прогоні (типово для HUGO — вони показують останню ціну навіть
//    для товару not in stock) тепер об'єднані в один рядок звіту, а не два
//    окремих — так зрозуміліше, що це одна подія, а не дві різні.
//
// УТОЧНЕННЯ 08.10.2026 (другий прогін, з діагностикою вище): виявилось, що
// дві різні причини ховались під однією помилкою:
//   - od.tanu.ua дійсно блокує дата-центрові IP — замість сторінки (~270Kб)
//     повертає заглушку ~885 байт без жодного тексту про наявність. Це не
//     лагодиться селекторами; потрібен інший канал перевірки (проксі-сервіс
//     з ротацією IP, або періодична ручна перевірка) — питання Павлу.
//   - phantom-drop.com.ua НЕ блокує — повертає повноцінну сторінку (~165Кб),
//     але в їхній темі WooCommerce `.stock` — порожній бейдж без тексту
//     (<p class="stock out-of-stock"></p>), текст лежить окремо в
//     `.outstock-qty`. Виправлено: якщо текст `.stock` порожній, статус
//     читається з CSS-класу (in-stock/out-of-stock), з фолбеком на сусідній
//     блок. Aveopt текст має одразу, тому для нього це просто не спрацьовує.
//
// ДОДАНО 08.10.2026 (запит Павла): "нужно что бы при смене цен у поставщика
// наша цена росла на столько же % на сколько поднял цену поставщик" —
// Павло обрав режим "пропонувати, я підтверджую" і "тільки при зростанні"
// (не знижувати при падінні ціни постачальника). Після оновлення
// product_suppliers цикл нижче читає view `product_cheapest_supplier`
// (SELECT DISTINCT ON product_id... WHERE in_stock=true ORDER BY price —
// та сама view, яку /api/order вже використовує для снепшоту постачальника
// при замовленні, тож тут той самий принцип "дропшипимо найдешевшого в
// наявності", а не довільного постачальника навмання). Якщо найдешевша
// ціна в наявності зросла більш ніж на 3% відносно buyPrice в
// products.json — створюється рядок у price_proposals (Supabase) і в
// Telegram-звіт додається рядок з посиланням-кнопкою
// /api/cron/price-proposal?id=...&action=approve|reject — Павло тапає з
// телефону, і при approve ціна одразу комітиться в products.json на
// GitHub (Contents API) під автодеплой, без мого втручання. Якщо для
// товару вже є pending-пропозиція — нову не створюємо (не спамимо, поки
// стару не вирішили).
//
// ДОДАНО 08.10.2026 (друга частина того ж запиту — "Тану Опт... Подключить
// платний прокси-сервіс", обране Павлом в AskUserQuestion): od.tanu.ua
// блокує дата-центрові IP (див. нотатку вище, ~885б заглушка замість
// сторінки). Павло зареєструвався в ScraperAPI (пробний період), ключ
// додано в Vercel як SCRAPERAPI_KEY. Запити ТІЛЬКИ до tanu.ua тепер ідуть
// не напряму, а через https://api.scraperapi.com/?api_key=...&url=... —
// ScraperAPI сам підбирає IP/заголовки, щоб не виглядати ботом; решта
// постачальників (Aveopt, Фантом, HUGO) як і раніше опитуються напряму,
// бо в них такої блокування немає і немає сенсу витрачати платні запити.
// Якщо SCRAPERAPI_KEY не заданий — тихо повертаємось до прямого fetch
// (той самий "не знайдено блок наявності" збій, що й раніше, без падіння
// всього прогону).
//
// ДОДАНО 08.10.2026 (новий постачальник від Павла: "залетів новий поставщик
// достаточно не плохой"): VIBER-SHOP (viber-shop.com.ua, ФОП Субботіна,
// Одеса) — перевірено вручну, працює на Prom.ua (та сама платформа й
// верстка, що й HUGO), тож перевикористовує той самий парсер без жодного
// нового селектора і без проксі (датацентрові IP у Prom.ua ніколи не
// блокувались — HUGO тому підтвердження). Перший товар — g12 (кемпінгова
// лампа BL-588, яка раніше майже зірвала замовлення Христини через
// протермінований "в наявності" і в Фантома, і в Aveopt) — знайдено аналог
// (JH-5800T, Power Bank + сонячна панель, 183.23₴) і додано як третій
// варіант постачальника, щоб не лишатись з одним джерелом на товар.

// ==================== 09.10.2026: два виправлення в один день ====================
// 1) Павло: "мне не пришел сегодня утром отчет". Причина знайдена в Supabase
//    (checked_at): прогін 09.10 стартував о 04:32 (Vercel Hobby crons мають
//    "гнучке вікно" ±1 год замість точних 04:00, це нормально й не баг), але
//    встиг записати лише 18 з 136 товарів за ~54с — тобто вперся у
//    maxDuration=60 і був вбитий Vercel ще ВСЕРЕДИНІ runWithConcurrency, так
//    і не дійшовши до sendTelegramReport() в кінці файлу. Звідси тиша.
//    Причина уповільнення — Тану Опт (єдиний постачальник через ScraperAPI-
//    проксі, ліміт 3 одночасних запити, до 25с на спробу + повтор) при 136
//    товарах (було ~125 до VIBER-SHOP) почав іноді не вкладатись у бюджет.
//    Рішення: CHECK_PHASE_DEADLINE_MS нижче — через Promise.race відсікаємо
//    фазу опитування постачальників за 45с незалежно від того, скільки
//    запитів ще в польоті, і ГАРАНТОВАНО доходимо до відправки звіту —
//    навіть якщо встигли перевірити не всі 136 (це видно в самому звіті як
//    "X/136 товарів", а не мовчання). Недоперевірені товари підхопить
//    завтрашній прогін. Порядок товарів також перемішується (shuffle нижче),
//    щоб при регулярному впиранні в бюджет це не були щодня ОДНІ Й ТІ САМІ
//    останні за product_id товари — покриття ротується.
// 2) Питання Павла: "если позиция не в наличии то что происходит?" — чесна
//    відповідь була "нічого, лише звіт": сайт не знав про Supabase
//    product_suppliers.in_stock взагалі, товар лишався продаваним навіть
//    якщо ВСІ постачальники показували "немає в наявності" — та сама дірка,
//    що мало не зірвала замовлення Христини. Павло: "делай автоматически".
//    Тепер: якщо для товару всі повʼязані постачальники не в наявності —
//    товар автоматично ховається з сайту (isHidden: true + hiddenReason:
//    "out_of_stock" в products.json, той самий механізм GitHub Contents
//    API, що й price-proposal/route.ts). Щойно хоч один постачальник знову
//    показує "в наявності" — товар автоматично повертається. Позначка
//    hiddenReason навмисна: сезонні товари (вентилятори, кондиціонер),
//    приховані мною раніше вручну БЕЗ цього поля, ця автоматика не чіпає —
//    інакше вона почала б випадково повертати на сайт зимою кондиціонер.
//    Через те саме hiddenReason товар, прихований цією автоматикою,
//    лишається в activeProductIds (нижче) — інакше він перестав би
//    перевірятись одразу після приховання і ніколи не зміг би повернутись.
const CHECK_PHASE_DEADLINE_MS = 45_000;

const GITHUB_OWNER = "cravecom64-cmyk";
const GITHUB_REPO = "multimarket-site";
const PRODUCTS_PATH = "src/data/products.json";

// ЗМІНЕНО 01.11.2026: окрім видимості, той самий коміт оновлює закупку
// (buyPrice) до найдешевшого постачальника в наявності — правило Павла
// "пріоритет завжди найнижча закупка". Див. блок buyUpdates у GET.
type BuyPriceUpdate = { id: string; from: number; to: number; supplier: string };
// ДОДАНО 02.12.2026 (Павел: «при полной оплате у нас ррц была выше той которая
// у них или равна с учетом скидки» → «настрой»): автопідняття ціни для
// постачальників «за РРЦ», щоб ціна ПІСЛЯ знижки за повну оплату (-5%,
// discountedUnitPrice) була >= РРЦ. Тільки вгору, без підтвердження.
// 05.12.2026 (Павел): у пропозиції підняти ціну одразу видно маржу після
// підняття і позначку, якщо вона нижча за мінімум 35% (claude/pricing-rules.md).
// Ціну автоматично не піднімаємо — лишається кнопка.
const MIN_MARGIN = 0.35;
function proposalMarginNote(price: number, buy: number): string {
  if (!(price > 0) || !(buy > 0)) return "";
  const m = (price - buy) / price;
  const pct = Math.round(m * 100);
  return m < MIN_MARGIN ? `Маржа після підняття ${pct}% ⚠️ нижче 35% (для 35% потрібно ${formatUAH(ceilTo9(buy / 0.65))}).` : `Маржа після підняття ${pct}%.`;
}
type RrcPriceUpdate = { id: string; from: number; to: number; oldFrom: number | null; oldTo: number | null; rrc: number; supplier: string };
const ceilTo9 = (x: number) => {
  const n = Math.ceil(x);
  return n + ((9 - (n % 10)) + 10) % 10;
};
/** Мінімальна ціна на …9, у якої ціна зі знижкою за повну оплату >= rrc. */
function minPriceForRrc(rrc: number): number {
  let p = ceilTo9(rrc / (1 - FULL_PAY_DISCOUNT));
  while (discountedUnitPrice(p) < rrc) p += 10;
  return p;
}

async function applyVisibilityChangesToGitHub(
  toHide: string[],
  toUnhide: string[],
  buyUpdates: BuyPriceUpdate[] = [],
  colorUpdates: { id: string; color: string; soldOut: boolean }[] = [],
  rrcUpdates: RrcPriceUpdate[] = []
): Promise<{ ok: boolean; message: string }> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return {
      ok: false,
      message:
        "GITHUB_TOKEN не налаштовано на Vercel (те саме, що блокує й підтвердження цін у /api/cron/price-proposal) — потрібен fine-grained PAT з правом Contents: Read and write на репозиторій multimarket-site.",
    };
  }

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const getRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${PRODUCTS_PATH}?ref=main`,
    { headers: ghHeaders, cache: "no-store" }
  );
  if (!getRes.ok) {
    return { ok: false, message: `Не вдалось прочитати products.json з GitHub (HTTP ${getRes.status}).` };
  }
  const file = await getRes.json();
  const raw = Buffer.from(file.content, "base64").toString("utf-8");
  const data: Array<Record<string, unknown>> = JSON.parse(raw);

  for (const id of toHide) {
    const p = data.find((x) => x.id === id);
    if (p) {
      p.isHidden = true;
      p.hiddenReason = "out_of_stock";
    }
  }
  for (const id of toUnhide) {
    const p = data.find((x) => x.id === id);
    if (p) {
      delete p.isHidden;
      delete p.hiddenReason;
    }
  }
  for (const u of buyUpdates) {
    const p = data.find((x) => x.id === u.id);
    // Захист від гонки: міняємо, тільки якщо закупку ніхто не змінив з
    // моменту збірки (інакше вручну виставлене значення перетерлось би).
    if (p && Number(p.buyPrice) === u.from) p.buyPrice = u.to;
  }

  for (const u of rrcUpdates) {
    const p = data.find((x) => x.id === u.id);
    // Той самий захист від гонки: лише якщо ціну ніхто не змінив.
    if (p && Number(p.price) === u.from) {
      p.price = u.to;
      if (u.oldTo !== null) p.oldPrice = u.oldTo;
    }
  }

  for (const u of colorUpdates) {
    const p = data.find((x) => x.id === u.id);
    const colors = (p?.colors ?? []) as Array<Record<string, unknown> & { name: string; wire?: string }>;
    const c = colors.find((x) => variantLabel(x) === u.color);
    if (!c) continue;
    if (u.soldOut) c.soldOut = true;
    else delete c.soldOut;
  }

  const newRaw = JSON.stringify(data, null, 2) + "\n";
  const newContent = Buffer.from(newRaw, "utf-8").toString("base64");

  const summary =
    [
      toHide.length > 0 ? `приховано ${toHide.length}` : null,
      toUnhide.length > 0 ? `повернено ${toUnhide.length}` : null,
      buyUpdates.length > 0 ? `закупка ${buyUpdates.length}` : null,
      colorUpdates.length > 0 ? `кольори ${colorUpdates.length}` : null,
      rrcUpdates.length > 0 ? `ціна за РРЦ ${rrcUpdates.length}` : null,
    ]
      .filter(Boolean)
      .join(", ") || "без змін";

  const putRes = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${PRODUCTS_PATH}`, {
    method: "PUT",
    headers: { ...ghHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `chore: автооновлення каталогу (${summary}) — наявність і ціни постачальників`,
      content: newContent,
      sha: file.sha,
      branch: "main",
    }),
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    return { ok: false, message: `GitHub відхилив коміт (HTTP ${putRes.status}): ${errText.slice(0, 200)}` };
  }

  return { ok: true, message: "Закомічено в GitHub, Vercel задеплоїть зміну протягом хвилини." };
}

function shuffle<T>(arr: T[]): T[] {
  const result = arr.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export const maxDuration = 60;

function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

interface SupplierRow {
  id: number;
  product_id: string;
  supplier_id?: number;
  url: string;
  price: string | number | null;
  in_stock: boolean;
  // ДОДАНО 04.11.2026: "manual" — закупка домовлена окремо (напр. доларовий
  // прайс VIBER-SHOP нижчий за ціну на їхньому сайті). Для таких рядків
  // перевіряємо лише наявність, ціну з сайту постачальника не записуємо.
  price_source?: string | null;
  // ДОДАНО 07.11.2026: колір картки (colors[].name), якщо посилання веде на
  // сторінку конкретного кольору (у LUGI кожен колір гірлянди — окремий
  // товар). NULL — посилання на весь товар.
  color?: string | null;
  // артикул у постачальника — для пошуку у його XML-вивантаженні
  supplier_sku?: string | null;
  // ДОДАНО 07.11.2026: для manual-рядків — остання відома роздрібна ціна на
  // сайті постачальника (сигнал "роздріб подорожчав → перевір дроп-ціну").
  retail_price?: number | null;
  suppliers: { name: string } | { name: string }[] | null;
}

interface CheckResult {
  inStock: boolean;
  price: number | null;
  error?: string;
  // 16.11.2026: сторінку товару постачальник видалив (HTTP 404) — це не збій
  // перевірки, а «товару більше немає»: рахуємо як «немає в наявності».
  gone?: boolean;
}

interface FailureInfo {
  productId: string;
  supplier: string;
  reason: string;
}

interface CheapestSupplierRow {
  product_id: string;
  supplier_name: string;
  supplier_price: number;
}

const SITE_URL = "https://www.multi-market.com.ua";
const PRICE_INCREASE_THRESHOLD = 0.03;

// id -> назва товару (products.json) — щоб у звіті було видно, що саме це
// за товар, а не тільки внутрішній код типу "bk02".
const productNameById = new Map<string, string>(
  (productsData as Array<{ id: string; name: string }>).map((p) => [p.id, p.name])
);

function rowLabel(row: { product_id: string; color?: string | null }): string {
  return productLabel(row.product_id) + (row.color ? ` — колір «${row.color}»` : "");
}

function productLabel(productId: string): string {
  const name = productNameById.get(productId);
  return name ? `${name} (${productId})` : productId;
}

function supplierNameOf(row: SupplierRow): string {
  const s = row.suppliers;
  if (!s) return "?";
  return Array.isArray(s) ? s[0]?.name ?? "?" : s.name ?? "?";
}

// ВИПРАВЛЕНО 08.10.2026 (перший реальний прогін через ScraperAPI-проксі для
// Тану Опт, см. buildFetchTarget): до цього код лише міняв нерозривний
// пробіл ( ) на звичайний, але сам пробіл між розрядами (напр.
// "11 375") лишався — і regex захоплював тільки "11". Через бот-блок ми до
// цього ЖОДНОГО разу не бачили справжню ціну з tanu.ua, тож цей баг був
// непомітний. Знайдено по кривих цінах у першому ж вдалому прогоні
// (11375₴ → записалось як 11₴ і т.п. для товарів дорожчих за 1000₴).
// Тепер прибираємо ВСІ пробіли (і звичайні, і нерозривні) перед пошуком
// числа, а не тільки замінюємо один вид на інший.
// ВИПРАВЛЕНО 01.11.2026: WooCommerce-теми (Aveopt, Фантом) пишуть тисячі
// через КРАПКУ ("1.060 ₴"), і старий парсер читав це як 1,06 ₴ (знайдено на
// bk23 Aveopt: 1 060 ₴ записалось як 1.06). Тепер група з рівно трьох цифр
// після роздільника вважається тисячами, а копійки — це 1-2 цифри в кінці.
function extractPrice(text: string): number | null {
  const cleaned = text.replace(/[\s\u00a0]+/g, "");
  const match = cleaned.match(/\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?/);
  if (!match) return null;
  let num = match[0];
  const thousands = num.match(/^(\d{1,3}(?:[.,]\d{3})+)([.,]\d{1,2})?$/);
  if (thousands) {
    num = thousands[1].replace(/[.,]/g, "") + (thousands[2] ? "." + thousands[2].slice(1) : "");
  } else {
    num = num.replace(",", ".");
  }
  const value = parseFloat(num);
  return Number.isFinite(value) ? value : null;
}

// ДОДАНО 08.10.2026 (відгук Павла: "мне ну понятны коды бк... тисячі треба
// якось зрозуміліше писати" — після того, як він побачив "11₴ → 11375₴" у
// звіті, поки я саме ловив і правив баг з парсингом ціни). Форматуємо суми
// в Telegram-звіті по-людськи: пробіл як розділювач тисяч, кома замість
// крапки для копійок (укр. формат), без ",00" коли копійок немає.
function formatUAH(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const [intPart, fracPart] = rounded.toFixed(2).split(".");
  const withSpaces = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return fracPart === "00" ? `${withSpaces}₴` : `${withSpaces},${fracPart}₴`;
}

// Тану Опт (od.tanu.ua) блокує серверні IP — для цього домену, якщо є
// SCRAPERAPI_KEY, запит іде через ScraperAPI замість напряму. Решта
// постачальників такої проблеми не мають, тож проксі їм не потрібен.
function buildFetchTarget(url: string): { fetchUrl: string; viaProxy: boolean } {
  const scraperApiKey = process.env.SCRAPERAPI_KEY;
  if (scraperApiKey && url.includes("tanu.ua")) {
    return {
      fetchUrl: `https://api.scraperapi.com/?api_key=${scraperApiKey}&url=${encodeURIComponent(url)}`,
      viaProxy: true,
    };
  }
  return { fetchUrl: url, viaProxy: false };
}

// ДОДАНО 08.10.2026: простий лічильник-семафор, що обмежує, скільки
// запитів до ScraperAPI летить ОДНОЧАСНО (незалежно від загальної
// паралельності 9 у runWithConcurrency нижче, яка ділиться між усіма
// постачальниками). Причина: коли піднімали загальну паралельність 6→9,
// зявились збої "HTTP 429" саме від ScraperAPI (пробний тариф не тримає
// стільки одночасних запитів) — а не від самого Тану Опт. Aveopt/Фантом/
// HUGO йдуть напряму і цей ліміт на них не діє.
const PROXY_CONCURRENCY_LIMIT = 3;
let activeProxyRequests = 0;
const proxyWaitQueue: Array<() => void> = [];

function acquireProxySlot(): Promise<() => void> {
  return new Promise((resolve) => {
    const grant = () => {
      activeProxyRequests++;
      resolve(() => {
        activeProxyRequests--;
        const next = proxyWaitQueue.shift();
        if (next) next();
      });
    };
    if (activeProxyRequests < PROXY_CONCURRENCY_LIMIT) grant();
    else proxyWaitQueue.push(grant);
  });
}

// ДОДАНО 08.10.2026 (питання Павла: "что будем делать с теми, что не
// удалось спарсить?") — ScraperAPI бере IP з пулу, і частина IP вже
// забанена в Тану Опт, а частина ще ні; тому результат "пливе" від прогону
// до прогону (сьогодні бачили і 23/35, і 17/35). Один повторний запит через
// проксі зазвичай дістає ІНШИЙ IP з пулу, тож непогано піднімає відсоток
// успіху без додаткової плати (ScraperAPI не рахує з клієнта запити, на
// які він сам визначив помилку відповіді — рахуються тільки успішні HTTP
// 200 від їхнього боку, а наш "бот-захист" це саме такий 200 з коротким
// тілом, тож повтор коштує як ще один звичайний запит). Повторюємо лише
// коли це явно той самий патерн (короткий HTML без слова "наявність") —
// інші помилки (мережа, таймаут) повторювати сенсу мало.
async function fetchSupplierStatusOnce(url: string): Promise<CheckResult> {
  const { fetchUrl, viaProxy } = buildFetchTarget(url);
  // ДОДАНО 08.10.2026: усі запити до tanu.ua йдуть через ОДИН і той самий
  // ScraperAPI-ключ (пробний тариф), тож тримаємо для НИХ окрему, нижчу
  // паралельність (releaseProxySlot нижче) — незалежно від загальної
  // паралельності 9 для решти постачальників, яким проксі не потрібен.
  const releaseProxySlot = viaProxy ? await acquireProxySlot() : null;
  try {
    const res = await fetch(fetchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        "Accept-Language": "uk-UA,uk;q=0.9,ru;q=0.8",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      },
      cache: "no-store",
      // ScraperAPI сам ходить на цільовий сайт і це займає довше за прямий
      // fetch (ротація IP, повтори на боці проксі) — для нього даємо більше
      // часу, ніж для прямих запитів до решти постачальників.
      signal: AbortSignal.timeout(viaProxy ? 25000 : 15000),
    });

    if (res.status === 404 || res.status === 410) return { inStock: false, price: null, gone: true };
    if (!res.ok) return { inStock: false, price: null, error: `HTTP ${res.status}` };

    const html = await res.text();
    const $ = cheerio.load(html);

    let stockText = "";
    let priceText = "";

    if (url.includes("aveopt.com.ua") || url.includes("phantom-drop.com.ua")) {
      // WooCommerce
      const $stock = $(".summary .stock, .entry-summary .stock").first();
      stockText = $stock.text().trim();
      // Знахідка 08.10.2026: у теми Фантома `.stock` — порожній бейдж без
      // тексту (<p class="stock out-of-stock"></p>), статус читається тільки
      // з CSS-класу; людський текст "Нема в наявності" лежить окремо в
      // `.outstock-qty`/`.instock-qty`. Якщо текст порожній — пробуємо клас,
      // а якщо й класу немає — той сусідній блок. В Aveopt текст є одразу,
      // тож для нього це просто ніколи не спрацьовує (безпечний фолбек).
      if (!stockText) {
        const stockClass = $stock.attr("class") || "";
        if (/out-?of-?stock/i.test(stockClass)) stockText = "немає в наявності";
        else if (/\bin-?stock\b/i.test(stockClass)) stockText = "в наявності";
        else stockText = $(".outstock-qty, .instock-qty").first().text().trim();
      }
      // Якщо товар зі знижкою, у .price дві суми (стара в <del>, актуальна в
      // <ins>) — беремо актуальну, а не першу-ліпшу.
      priceText =
        $(".summary .price ins, .entry-summary .price ins").first().text().trim() ||
        $(".summary .price, .entry-summary .price").first().text().trim();
    } else if (url.includes("hugo.com.ua") || url.includes("viber-shop.com.ua")) {
      // Prom.ua — VIBER-SHOP (ФОП Субботіна, Одеса, 08.10.2026) працює на тій самій
      // платформі/темі, що й HUGO: ті самі класи b-product-data__item_type_* і
      // b-product-cost__price підтверджені вручну на реальній картці товару
      // (кемпінговий дрон 1 Million Drone) перед додаванням постачальника.
      stockText = $('[class*="b-product-data__item_type_"]').first().text().trim();
      if (!stockText) {
        stockText = $(".cs-sticky-panel__product-status").first().text().trim();
      }
      priceText = $(".b-product-cost__price").first().text().trim();
    } else if (url.includes("lugi.com.ua")) {
      // ДОДАНО 07.11.2026: LUGI (OpenCart, тема luxshop). Видимі на сторінці
      // блоки .stock-status належать каруселі "схожих товарів", а не самому
      // товару, тому наявність беремо зі schema.org-розмітки Product
      // (offers.availability — InStock / OutOfStock / PreOrder…). JSON там
      // невалідний (JSON.parse падає), тому витягуємо регуляркою саме з
      // блоку Product. Ціна в розмітці — РОЗДРІБНА (629 ₴ проти оптових
      // 493 ₴ для гірлянди ny01), оптова видна лише в кабінеті дропшипера,
      // тож як закупку її не беремо (price_source = manual). З 07.11.2026
      // читаємо її лише як роздрібний сигнал — див. retail_price нижче.
      const productLd = (html.match(/"@type"\s*:\s*"Product"[\s\S]*?"offers"\s*:\s*\{[\s\S]*?\}/) || [""])[0];
      const availability = (productLd.match(/"availability"\s*:\s*"https?:\/\/schema\.org\/(\w+)"/) || [])[1];
      if (availability) {
        stockText = /^(InStock|LimitedAvailability|InStoreOnly|OnlineOnly)$/.test(availability)
          ? "в наявності"
          : "немає в наявності";
      }
      priceText = (productLd.match(/"price"\s*:\s*"?([\d.,\s]+)"?/) || [])[1] ?? "";
    } else if (url.includes("tanu.ua")) {
      // Хорошоп
      stockText = $(".product-header__availability").first().text().trim();
      priceText = $(".product-price").first().text().trim();
    } else {
      return { inStock: false, price: null, error: "невідомий домен постачальника — потрібен новий парсер" };
    }

    if (!stockText) {
      // Діагностика (08.10.2026): якщо в усьому отриманому HTML взагалі
      // немає слова "наявність"/"відсутн", це не збіг селектора з версткою,
      // а ознака того, що сервер віддав зовсім іншу сторінку (бот-захист/
      // challenge) — на відміну від того, що бачить звичайний браузер.
      const hasAvailWordAnywhere = /наявн|відсутн/i.test(html);
      const reason = hasAvailWordAnywhere
        ? `блок наявності не знайдено (верстка відрізняється, html ${html.length}б)`
        : `схоже на бот-захист: у відповіді взагалі немає слова "наявність" (html ${html.length}б) — ймовірно, сайт віддає інший контент серверним IP`;
      return { inStock: false, price: null, error: reason };
    }

    const inStock = !/немає|нема\s|нема в|відсутн/i.test(stockText);
    const price = extractPrice(priceText);

    return { inStock, price };
  } catch (err) {
    return { inStock: false, price: null, error: err instanceof Error ? err.message : String(err) };
  } finally {
    releaseProxySlot?.();
  }
}

// РОЗШИРЕНО 08.10.2026 (перший реальний прогін із повтором + concurrency
// 6→9, див. нижче): зʼявився НОВИЙ тип збою — "HTTP 429" від самого
// ScraperAPI (забагато одночасних запитів на пробному тарифі), а не від
// Тану Опт. Раніше повтор ловив лише "бот-захист"; тепер ловимо й 429 —
// це теж тимчасова, а не постійна помилка, і повтор (особливо після того,
// як інші запити до проксі звільнять слот — див. acquireProxySlot нижче)
// цілком може пройти.
function isRetryableProxyError(error: string | undefined): boolean {
  return !!error && (error.includes("схоже на бот-захист") || error.includes("HTTP 429"));
}

// ДОДАНО 09.11.2026: XML-вивантаження постачальника (suppliers.feed_url).
// Сайт LUGI стоїть за захистом хостингу, який не пускає хмарні сервери
// (сторінка "Захищена сторінка", HTTP 429) — тож наявність і РРЦ беремо з
// їхнього офіційного вивантаження для дропшиперів (те саме, що забирають
// Prom/Rozetka), шукаючи товар за артикулом (product_suppliers.supplier_sku).
// Вивантаження велике (~12 МБ, ~4400 товарів), качаємо його один раз на прогін.
type FeedOffer = { available: boolean; price: number | null; qty: number | null };

// Артикули LUGI часом містять кириличні літери, схожі на латинські
// ("6МBY" з кириличною М) — порівнюємо в нормалізованому вигляді.
function normSku(s: string): string {
  const map: Record<string, string> = { А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", І: "I" };
  return s.trim().toUpperCase().replace(/[АВЕКМНОРСТХІ]/g, (ch) => map[ch] ?? ch);
}

// keyBy "offerId": вивантаження з фільтром product_ids (Aveopt/aveon) —
// товар шукаємо за id пропозиції (<offer id="…">), він же supplier_sku.
async function loadFeed(url: string, keyBy: "vendorCode" | "offerId" = "vendorCode"): Promise<Map<string, FeedOffer> | { error: string }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; MultiMarketStockCheck/1.0; +https://www.multi-market.com.ua)" },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return { error: `вивантаження: HTTP ${res.status}` };
    const xml = await res.text();
    const map = new Map<string, FeedOffer>();
    for (const chunk of xml.split("<offer ").slice(1)) {
      const sku =
        keyBy === "offerId"
          ? /^id="([^"]+)"/.exec(chunk)?.[1]
          : /<vendorCode>(?:<!\[CDATA\[)?([^<\]]+)/.exec(chunk)?.[1];
      if (!sku) continue;
      const head = chunk.slice(0, chunk.indexOf(">"));
      const available = /available="true"/.test(head);
      const priceRaw = /<price>([^<]+)<\/price>/.exec(chunk)?.[1];
      const qtyRaw = /<quantity_in_stock>([^<]+)<\/quantity_in_stock>/.exec(chunk)?.[1];
      const price = priceRaw ? Number(priceRaw.replace(",", ".")) : null;
      const qty = qtyRaw !== undefined ? Number(qtyRaw) : null;
      map.set(normSku(sku), {
        available,
        price: price !== null && Number.isFinite(price) && price > 0 ? price : null,
        qty: qty !== null && Number.isFinite(qty) ? qty : null,
      });
    }
    if (keyBy === "vendorCode" && map.size < 100) return { error: `вивантаження: підозріло мало товарів (${map.size})` };
    return map;
  } catch (e) {
    return { error: `вивантаження: ${e instanceof Error ? e.message : "помилка"}` };
  }
}

// feed_mode "stock" (Aveopt, з 10.11.2026): ціна у вивантаженні — роздрібна,
// а не дроп, тож з нього беремо лише наявність і лише в щогодинних прогонах;
// щоденна перевірка, як і раніше, читає сторінку товару (там дроп-ціна).
// feed_url з "{ids}" — у product_ids підставляються наші артикули (id
// пропозицій), і файл важить кілька КБ замість 40 МБ.
function supplierOf(row: SupplierRow): { feed_url?: string | null; feed_mode?: string | null } | null {
  const s = (row as unknown as { suppliers?: unknown }).suppliers;
  return ((Array.isArray(s) ? s[0] : s) as { feed_url?: string | null; feed_mode?: string | null } | null) ?? null;
}

function feedUrlOf(row: SupplierRow, feedRun = true): string | null {
  const sup = supplierOf(row);
  if (!sup?.feed_url) return null;
  if (sup.feed_mode === "stock" && !feedRun) return null;
  // 17.11.2026: товар, якого немає у вивантаженні-шаблоні (не знайдено id
  // пропозиції), перевіряємо як раніше — сторінкою, а не «помилкою артикулу».
  if (sup.feed_url.includes("{ids}") && !row.supplier_sku) return null;
  return sup.feed_url;
}

// ДОДАНО 07.11.2026: LUGI на кілька паралельних запитів з одного IP
// відповідає "HTTP 429" (через це частина товарів LUGI щоранку не
// перевірялась, а з окремими сторінками кольорів запитів до них стало
// більше). Тож до lugi.com.ua ходимо по одному з паузою, а на 429 —
// ще одна спроба після паузи.
const SERIAL_HOSTS = ["lugi.com.ua"];
const SERIAL_GAP_MS = 700;
let serialChain: Promise<unknown> = Promise.resolve();
function runSerial<T>(fn: () => Promise<T>): Promise<T> {
  const run = serialChain.then(async () => {
    try {
      return await fn();
    } finally {
      await new Promise((r) => setTimeout(r, SERIAL_GAP_MS));
    }
  });
  serialChain = run.catch(() => undefined);
  return run;
}

async function fetchSupplierStatus(url: string): Promise<CheckResult> {
  if (SERIAL_HOSTS.some((h) => url.includes(h))) {
    return runSerial(async () => {
      const first = await fetchSupplierStatusOnce(url);
      if (first.error !== "HTTP 429") return first;
      await new Promise((r) => setTimeout(r, 3000));
      return fetchSupplierStatusOnce(url);
    });
  }
  const first = await fetchSupplierStatusOnce(url);
  const { viaProxy } = buildFetchTarget(url);
  if (viaProxy && isRetryableProxyError(first.error)) {
    const retry = await fetchSupplierStatusOnce(url);
    if (!isRetryableProxyError(retry.error)) return retry; // другий IP/спроба пройшла — беремо її
  }
  return first;
}

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function runner() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return results;
}

// Групує збої по постачальнику: кількість + один приклад причини —
// замість плаского списку з купою дублів однакової причини під різними
// кодами товарів, яким незрозуміло що робити.
function summarizeFailures(failures: FailureInfo[]): string[] {
  const bySupplier = new Map<string, FailureInfo[]>();
  for (const f of failures) {
    if (!bySupplier.has(f.supplier)) bySupplier.set(f.supplier, []);
    bySupplier.get(f.supplier)!.push(f);
  }
  return Array.from(bySupplier.entries()).map(
    ([supplier, items]) => `• ${supplier}: ${items.length} шт. — ${items[0].reason}`
  );
}

// ---- Підсумок сайту за вчора (для ранкового звіту) ----
// Markdown у Telegram ламається на * _ ` [ у назвах товарів — прибираємо їх.
const mdSafe = (s: string) => s.replace(/[*_`\[\]]/g, "");

async function buildDailySiteLines(supabase: NonNullable<ReturnType<typeof supabaseServer>>): Promise<string[]> {
  const yesterday = addDays(kyivToday(), -1);
  const dayBefore = addDays(yesterday, -1);
  const [y, p, top, src] = await Promise.all([
    getSiteSummary(supabase, yesterday, yesterday),
    getSiteSummary(supabase, dayBefore, dayBefore),
    getTopProducts(supabase, yesterday, yesterday, 3),
    getSiteSources(supabase, yesterday, yesterday).catch(() => [] as SourceStat[]),
  ]);
  const cmp = dayBefore >= CLEAN_DATA_FROM;
  const d = (cur: number, prev: number) => (cmp ? ` (${pctDelta(cur, prev) || "без змін"}, позавчора ${prev})` : "");

  const lines = [
    `☀️ *Сайт учора, ${fmtDay(yesterday)}*`,
    `👀 Живих відвідувачів: *${y.sessions}*${d(y.sessions, p.sessions)} (без 404-сміття, ботів і своїх)`,
    ...(src.length
      ? [
          `   ${(["chatgpt", "google_organic", "google_ads", "direct", "other"] as const)
            .map((k) => ({ k, n: src.find((s) => s.source === k)?.sessions ?? 0 }))
            .filter((x) => x.n > 0 || x.k === "chatgpt" || x.k === "google_organic" || x.k === "direct")
            .map((x) => `${SOURCE_LABELS[x.k]} ${x.n}`)
            .join(" · ")}`,
        ]
      : []),
    `🛒 Додали в кошик: *${y.addedToCart}*${d(y.addedToCart, p.addedToCart)} · почали оформлення: ${y.beganCheckout}`,
    `✅ Замовлень: *${y.orders}*${y.orders ? ` на ${fmtUAHStat(y.revenue)}` : ""}${d(y.orders, p.orders)}`,
  ];
  if (y.checkoutErrors > 0) lines.push(`⚠️ Помилок при оформленні: ${y.checkoutErrors}`);
  if (top.length > 0) {
    lines.push("🔝 Найпопулярніші:");
    for (const t of top) {
      const parts = [`${t.views} перегл.`];
      if (t.carts) parts.push(`${t.carts} у кошик`);
      if (t.orders) parts.push(`${t.orders} замовл.`);
      lines.push(`   • ${mdSafe(t.name)} — ${parts.join(", ")}`);
    }
  }
  return lines;
}

async function sendTelegramText(text: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown", disable_web_page_preview: true }),
  });
  if (!res.ok) console.error("[check-suppliers] Telegram send failed:", await res.text());
}

async function sendTelegramReport(
  changes: string[],
  failures: FailureInfo[],
  proposalLines: string[],
  visibilityLines: string[],
  checked: number,
  scoped: number,
  buyLines: string[] = [],
  siteLines: string[] = []
) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;

  // ДОДАНО 04.11.2026: ранковий звіт починається з підсумку сайту за вчора.
  const lines: string[] = [];
  if (siteLines.length > 0) lines.push(...siteLines, "");
  lines.push(`📦 *Щоденна перевірка постачальників* (${checked}/${scoped} товарів)`);

  if (changes.length > 0) {
    lines.push("", ...changes.map((c) => `• ${c}`));
  } else {
    lines.push("", "Без змін — усе як учора.");
  }

  // ДОДАНО 09.10.2026: автоприховання/повернення товарів через повну
  // відсутність у постачальників — окрема секція, щоб не губилось серед
  // звичайних змін ціни/наявності (див. коментар на початку файлу).
  if (visibilityLines.length > 0) {
    lines.push("", "👁️ *Видимість на сайті:*", ...visibilityLines);
  }

  if (buyLines.length > 0) {
    lines.push("", "🧾 *Закупка в каталозі → найдешевший постачальник:*", ...buyLines);
  }

  if (proposalLines.length > 0) {
    lines.push("", "💰 *Пропозиції по ціні* (тап по посиланню з телефону):", ...proposalLines);
  }

  if (failures.length > 0) {
    lines.push("", `⚠️ Не вдалось перевірити (${failures.length}):`, ...summarizeFailures(failures));
  }

  const text = lines.join("\n");

  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown", disable_web_page_preview: true }),
  });
  if (!tgRes.ok) {
    console.error("[check-suppliers] Telegram send failed:", await tgRes.text());
  }
}

// ДОДАНО 10.11.2026: частина щогодинних прогонів повертала голий Vercel 500
// без деталей — тепер помилка повертається текстом (видно в
// net._http_response у Supabase), щоб знайти причину.
export async function GET(req: NextRequest) {
  try {
    return await handleGet(req);
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const where = err instanceof Error ? (err.stack ?? "").split("\n").slice(1, 4).join(" | ") : "";
    console.error("[check-suppliers] unhandled:", message, where);
    return NextResponse.json({ error: "unhandled", message, where }, { status: 500 });
  }
}

async function handleGet(req: NextRequest) {
  // Vercel сам підставляє "Authorization: Bearer $CRON_SECRET" при виклику
  // за розкладом (vercel.json), якщо в Project Settings → Environment
  // Variables заданий CRON_SECRET — тож цей env var треба один раз додати
  // вручну на Vercel (сюди немає прямого доступу з цієї сесії).
  const expected = process.env.CRON_SECRET;
  // ДОДАНО 09.11.2026 (Павло: "да настрой" — щогодинна перевірка LUGI):
  // ?scope=feeds — легкий прогін лише по постачальниках з XML-вивантаженням.
  // Його щогодини викликає pg_cron у Supabase з окремим токеном
  // (private_settings.stock_check_token), який дає право ЛИШЕ на цей режим.
  const feedOnly = req.nextUrl.searchParams.get("scope") === "feeds";
  const auth = req.headers.get("authorization");
  if (expected && auth !== `Bearer ${expected}`) {
    let ok = false;
    if (feedOnly && auth?.startsWith("Bearer ")) {
      const db = supabaseServer();
      const { data: tok } = db
        ? await db.from("private_settings").select("value").eq("key", "stock_check_token").maybeSingle()
        : { data: null };
      ok = Boolean(tok?.value && tok.value.length >= 32 && auth === `Bearer ${tok.value}`);
    }
    if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // ДОДАНО 08.10.2026: під час налагодження ScraperAPI-проксі я кілька разів
  // руками викликав цей ендпоінт, щоб перевірити виправлення на живих даних
  // — і Павлу прилетіло кілька Telegram-звітів поспіль із різними цифрами,
  // що виглядало як збій. ?notify=false дозволяє запустити перевірку й
  // записати результат у Supabase, не турбуючи Telegram — для ручного
  // тестування (справжній щоденний крон від Vercel завжди йде без цього
  // параметра, тож його сповіщення не зачіпає).
  const notify = req.nextUrl.searchParams.get("notify") !== "false";

  const supabase = supabaseServer();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase не налаштовано" }, { status: 500 });
  }

  // ЗМІНЕНО 09.10.2026: товари, приховані САМЕ цією автоматикою
  // (hiddenReason === "out_of_stock"), лишаються в скоупі — інакше вони
  // перестали б перевірятись одразу після приховання і ніколи не змогли б
  // автоматично повернутись на сайт. Сезонні товари (isHidden без
  // hiddenReason) як і раніше повністю виключені з перевірки.
  const activeProductIds = new Set(
    (productsData as Array<{ id: string; isHidden?: boolean; hiddenReason?: string }>)
      .filter((p) => !p.isHidden || p.hiddenReason === "out_of_stock")
      .map((p) => p.id)
  );

  const { data: rows, error } = await supabase
    .from("product_suppliers")
    .select("id, product_id, supplier_id, url, price, in_stock, price_source, retail_price, color, supplier_sku, suppliers(name, price_rule, feed_url, feed_mode)")
    .order("product_id");

  if (error || !rows) {
    return NextResponse.json({ error: "Supabase query failed", details: error?.message }, { status: 500 });
  }

  // ДОДАНО 30.10.2026: постачальників, з якими більше не працюємо (у назві
  // позначка "ПРИПИНЕНО", напр. "Тану Опт (ПРИПИНЕНО 09.10.2026)"), не
  // перевіряємо. Їхні посилання вже мертві: щодня давали лише помилки в звіті
  // й з'їдали час із жорсткого дедлайну CHECK_PHASE_DEADLINE_MS, через що
  // живі постачальники встигали перевіритись не всі. Усі такі рядки вже
  // стоять in_stock=false, тож на авто-приховання й вибір найдешевшого
  // постачальника це не впливає.
  const isStoppedSupplier = (r: SupplierRow) => /ПРИПИНЕНО/i.test(supplierNameOf(r));
  const allScoped = (rows as unknown as SupplierRow[]).filter(
    (r) => activeProductIds.has(r.product_id) && !isStoppedSupplier(r)
  );
  // У режимі feeds перевіряємо лише рядки з вивантаженням, але інші рядки тих
  // самих товарів лишаються в розрахунку наявності (зі збереженим in_stock) —
  // щоб не сховати товар, який є в іншого постачальника.
  const feedProductIds = new Set(allScoped.filter((r) => feedUrlOf(r)).map((r) => r.product_id));
  const scoped = feedOnly ? allScoped.filter((r) => feedProductIds.has(r.product_id)) : allScoped;
  const toCheck = feedOnly ? scoped.filter((r) => feedUrlOf(r)) : scoped;
  const useFeed = (r: SupplierRow) => feedUrlOf(r, feedOnly);

  const changes: string[] = [];
  const failures: FailureInfo[] = [];
  // ДОДАНО 30.10.2026: журнал змін для оцінки надійності постачальників у
  // командному центрі (supplier_stock_events). Пишемо одним insert-ом після
  // фази перевірки.
  type StockEvent = {
    product_supplier_id: number;
    product_id: string;
    supplier_id: number | null;
    event:
      | "out_of_stock"
      | "back_in_stock"
      | "price_up"
      | "price_down"
      | "check_failed"
      | "retail_price_up"
      | "retail_price_down";
    old_price?: number | null;
    new_price?: number | null;
  };
  const stockEvents: StockEvent[] = [];
  const evBase = (r: SupplierRow) => ({
    product_supplier_id: r.id,
    product_id: r.product_id,
    supplier_id: r.supplier_id ?? null,
  });
  let checked = 0;

  // ДОДАНО 09.10.2026: найкраще відоме знання "в наявності чи ні" по кожному
  // рядку product_suppliers — стартує зі вчорашнього значення з БД і
  // оновлюється по ходу прогону для тих рядків, які встигли перевіритись.
  // Використовується нижче для рішення про авто-приховання/повернення
  // товару — так воно коректно працює навіть якщо через CHECK_PHASE_DEADLINE_MS
  // не всі постачальники товару встигли перевіритись цим прогоном.
  const currentStock = new Map<number, boolean>();
  // ДОДАНО 07.11.2026: свіжа роздрібна ціна (= РРЦ у LUGI) по рядках цього прогону
  const freshRetail = new Map<number, number>();
  for (const r of scoped) currentStock.set(r.id, r.in_stock);

  // ЗМІНЕНО 09.10.2026: Promise.race із жорстким дедлайном замість простого
  // await — гарантує, що фаза опитування постачальників ніколи не зʼїсть
  // увесь maxDuration=60с і ми завжди дійдемо до відправки звіту нижче (див.
  // коментар на початку файлу — причина сьогоднішньої тиші). Порядок товарів
  // перемішується, щоб при регулярному впиранні в дедлайн недоперевіреними
  // щодня лишались РІЗНІ товари, а не завжди одні й ті самі останні за
  // product_id.
  // вивантаження постачальників — по одному завантаженню на прогін
  const feedPromises = new Map<string, Promise<Map<string, FeedOffer> | { error: string }>>();
  for (const r of toCheck) {
    const f = useFeed(r);
    if (!f || feedPromises.has(f)) continue;
    if (f.includes("{ids}")) {
      const ids = toCheck.filter((x) => useFeed(x) === f && x.supplier_sku).map((x) => encodeURIComponent(x.supplier_sku!.trim()));
      feedPromises.set(f, loadFeed(f.replace("{ids}", ids.join(",")), "offerId"));
    } else {
      feedPromises.set(f, loadFeed(f));
    }
  }

  await Promise.race([
    // LUGI — окремою чергою по одному (див. SERIAL_HOSTS), щоб чекання на
    // їхню чергу не займало потоки решти постачальників.
    (async () => {
      const isSerial = (r: SupplierRow) => !useFeed(r) && SERIAL_HOSTS.some((h) => r.url.includes(h));
      await Promise.all([
        runWithConcurrency(shuffle(toCheck.filter((r) => !isSerial(r))), 9, checkRow),
        runWithConcurrency(shuffle(toCheck.filter(isSerial)), 1, checkRow),
      ]);
    })(),
    new Promise<void>((resolve) => setTimeout(resolve, CHECK_PHASE_DEADLINE_MS)),
  ]);
  async function statusFor(row: SupplierRow): Promise<CheckResult> {
    const feedUrl = useFeed(row);
    if (!feedUrl) return fetchSupplierStatus(row.url);
    const feed = await feedPromises.get(feedUrl)!;
    if (!(feed instanceof Map)) return { inStock: false, price: null, error: feed.error };
    if (!row.supplier_sku) return { inStock: false, price: null, error: "не вказано артикул постачальника (supplier_sku)" };
    const offer = feed.get(normSku(row.supplier_sku));
    // 25.11.2026: деяких кольорів LUGI немає у вивантаженні (напр. HP-N50B, чорний LEVINO 30000) —
    // тоді перевіряємо сторінку товару на сайті постачальника.
    if (!offer) {
      if (row.url && !row.url.includes("feed.")) return fetchSupplierStatus(row.url);
      return { inStock: false, price: null, error: `артикулу ${row.supplier_sku} немає у вивантаженні` };
    }
    const stockOnly = supplierOf(row)?.feed_mode === "stock";
    const feedInStock = offer.available && (offer.qty === null || offer.qty > 0);
    // 14.11.2026: у вивантаженні Aveopt (магазин aveon.net.ua на Prom) наявність
    // інколи розходиться з aveopt.com.ua (повербанки A-13/A-17 і g12: у
    // вивантаженні «немає», на сайті «В наявності, багато»). Тож якщо
    // вивантаження каже інше, ніж у нас записано, — підтверджуємо сторінкою
    // товару на aveopt.com.ua і віримо їй. Запитів мало: лише на зміни.
    if (stockOnly && feedInStock !== row.in_stock) {
      const page = await fetchSupplierStatus(row.url);
      return { inStock: page.inStock, price: null, error: page.error };
    }
    return { inStock: feedInStock, price: stockOnly ? null : offer.price };
  }

  async function checkRow(row: SupplierRow) {
      const supplierName = supplierNameOf(row);
      const result = await statusFor(row);
      checked++;

      if (result.error) {
        failures.push({ productId: row.product_id, supplier: supplierName, reason: result.error });
        stockEvents.push({ ...evBase(row), event: "check_failed" });
        return;
      }

      // Домовлена ціна: як закупку ціну з сайту постачальника не беремо (ні
      // запису в price, ні подій, ні пропозицій). Але з 07.11.2026 (ідея
      // Павла) запам'ятовуємо її як РОЗДРІБНУ: якщо роздріб помітно виріс,
      // скоріш за все виросла й дроп-ціна — у звіті з'являється нагадування
      // перевірити її в кабінеті постачальника.
      const isManual = row.price_source === "manual";
      let retailPrice: number | null = isManual ? result.price : null;
      if (isManual) result.price = null;
      const prevRetail = row.retail_price !== null && row.retail_price !== undefined ? Number(row.retail_price) : null;
      // той самий запобіжник від кривого парсингу, що й для звичайних цін
      if (retailPrice !== null && prevRetail !== null && prevRetail > 0 && (retailPrice < prevRetail / 3 || retailPrice > prevRetail * 3)) {
        retailPrice = null;
      }
      if (retailPrice !== null) freshRetail.set(row.id, retailPrice);
      const retailChanged =
        retailPrice !== null && prevRetail !== null && prevRetail > 0 && Math.abs(retailPrice - prevRetail) / prevRetail > PRICE_INCREASE_THRESHOLD;
      if (retailChanged) {
        const up = retailPrice! > prevRetail!;
        stockEvents.push({
          ...evBase(row),
          event: up ? "retail_price_up" : "retail_price_down",
          old_price: prevRetail,
          new_price: retailPrice,
        });
        if (up) {
          const pct = Math.round(((retailPrice! - prevRetail!) / prevRetail!) * 100);
          changes.push(
            `🔎 ${rowLabel(row)} у ${supplierName}: роздрібна ціна ${formatUAH(prevRetail!)} → ${formatUAH(retailPrice!)} (+${pct}%) — перевірте дроп-ціну в кабінеті`
          );
        }
      }

      // ДОДАНО 01.11.2026: запобіжник від кривого парсингу. Ціна, що змінилась
      // більш ніж утричі за добу, майже напевно прочитана неправильно (як
      // 1 060 ₴ → 1,06 ₴) — не записуємо її, щоб вона не стала "найдешевшим
      // постачальником" і не потрапила в закупку каталогу.
      const prevForGuard = row.price !== null ? Number(row.price) : null;
      if (
        result.price !== null &&
        prevForGuard !== null &&
        prevForGuard > 0 &&
        (result.price < prevForGuard / 3 || result.price > prevForGuard * 3)
      ) {
        failures.push({
          productId: row.product_id,
          supplier: supplierName,
          reason: `підозріла ціна ${result.price} (була ${prevForGuard}) — не записано, перевірте вручну`,
        });
        stockEvents.push({ ...evBase(row), event: "check_failed" });
        return;
      }

      currentStock.set(row.id, result.inStock);

      const prevInStock = row.in_stock;
      const prevPrice = row.price !== null ? Number(row.price) : null;
      const stockChanged = result.inStock !== prevInStock;
      const priceChanged =
        result.price !== null &&
        prevPrice !== null &&
        prevPrice > 0 &&
        Math.abs(result.price - prevPrice) / prevPrice > 0.03;

      if (stockChanged) {
        stockEvents.push({ ...evBase(row), event: result.inStock ? "back_in_stock" : "out_of_stock" });
      }
      if (priceChanged) {
        stockEvents.push({
          ...evBase(row),
          event: result.price! > prevPrice! ? "price_up" : "price_down",
          old_price: prevPrice,
          new_price: result.price,
        });
      }

      // Якщо і наявність, і ціна змінились одночасно (типово для HUGO — вони
      // показують останню ціну навіть для товару not in stock) — один рядок
      // замість двох, щоб було зрозуміло, що це одна подія.
      if (stockChanged && priceChanged) {
        const icon = result.inStock ? "✅" : "⛔";
        const statusWord = result.inStock ? "знову в наявності" : "закінчився";
        changes.push(
          `${icon} ${rowLabel(row)} у ${supplierName}: ${statusWord}, ${formatUAH(prevPrice!)} → ${formatUAH(result.price!)}`
        );
      } else if (stockChanged) {
        changes.push(
          `${result.inStock ? "✅ Знову в наявності" : result.gone ? "⛔ Сторінку товару видалено (404)" : "⛔ Закінчився"}: ${rowLabel(row)} у ${supplierName}` +
            (result.price !== null ? ` (${formatUAH(result.price)})` : "")
        );
      } else if (priceChanged) {
        changes.push(`💰 Зміна ціни: ${rowLabel(row)} у ${supplierName}: ${formatUAH(prevPrice!)} → ${formatUAH(result.price!)}`);
      }

      await supabase!
        .from("product_suppliers")
        .update({
          in_stock: result.inStock,
          price: result.price !== null ? result.price : row.price,
          checked_at: new Date().toISOString(),
          ...(retailPrice !== null ? { retail_price: retailPrice } : {}),
          ...(retailChanged ? { retail_price_changed_at: new Date().toISOString() } : {}),
        })
        .eq("id", row.id);
  }

  if (stockEvents.length > 0) {
    const { error: evError } = await supabase.from("supplier_stock_events").insert(stockEvents);
    if (evError) console.error("[check-suppliers] supplier_stock_events insert failed:", evError);
  }

  // ---- Авто-приховання/повернення товару, якщо ВСІ постачальники не в наявності ----
  // ДОДАНО 09.10.2026 (питання Павла "что происходит, если позиция не в
  // наличии", відповідь "делай автоматически") — див. коментар на початку
  // файлу. Рахуємо по currentStock (найкраще відоме знання, мікс свіжих і
  // вчорашніх даних), а не тільки по тому, що встигли перевірити ЦИМ
  // прогоном — інакше кожен недоперевірений товар хибно виглядав би "немає
  // в наявності всюди".
  // ЗМІНЕНО 07.11.2026 (Павло: "если в гирлянде 5 цветов и один закончился —
  // убирать этот цвет автоматом"). Посилання з полем color відповідають за
  // свій колір; посилання без color — за весь товар. Колір доступний, якщо
  // в наявності хоч одне його посилання (або, коли власних посилань немає,
  // посилання на весь товар). Колір без жодного відомого посилання —
  // "невідомо": не ховаємо його, але й не рахуємо як наявність товару.
  type ColorMeta = { name: string; wire?: string; soldOut?: boolean };
  // Ключ варіанта = product_suppliers.color: "Жовтий" або "Жовтий, зелений дріт"
  const vkey = (c: ColorMeta) => variantLabel(c);
  const colorsById = new Map<string, ColorMeta[]>(
    (productsData as Array<{ id: string; colors?: ColorMeta[] }>)
      .filter((p) => Array.isArray(p.colors) && p.colors.length > 0)
      .map((p) => [p.id, p.colors!])
  );
  const linksByProduct = new Map<string, SupplierRow[]>();
  for (const row of scoped) {
    const arr = linksByProduct.get(row.product_id) ?? [];
    arr.push(row);
    linksByProduct.set(row.product_id, arr);
  }
  const stockOf = (r: SupplierRow) => currentStock.get(r.id) ?? r.in_stock;

  const productAnyInStock = new Map<string, boolean>();
  // колір → доступний (true/false); лише для кольорів з відомою наявністю
  const colorAvailability = new Map<string, Map<string, boolean>>();
  for (const [productId, links] of linksByProduct) {
    const general = links.filter((r) => !r.color);
    const generalInStock = general.some(stockOf);
    const colors = colorsById.get(productId);
    const hasColorLinks = links.some((r) => r.color);
    if (!colors || !hasColorLinks) {
      productAnyInStock.set(productId, links.some(stockOf));
      continue;
    }
    const avail = new Map<string, boolean>();
    for (const c of colors) {
      const own = links.filter((r) => r.color === vkey(c));
      if (own.length > 0) avail.set(vkey(c), own.some(stockOf));
      else if (general.length > 0) avail.set(vkey(c), generalInStock);
    }
    colorAvailability.set(productId, avail);
    productAnyInStock.set(productId, generalInStock || [...avail.values()].some(Boolean));
  }

  // Зміни "колір закінчився / повернувся" (поле soldOut у colors[]).
  type ColorUpdate = { id: string; color: string; soldOut: boolean };
  const colorUpdates: ColorUpdate[] = [];
  for (const [productId, avail] of colorAvailability) {
    if (!productAnyInStock.get(productId)) continue; // весь товар ховається — кольори не чіпаємо
    for (const c of colorsById.get(productId) ?? []) {
      const a = avail.get(vkey(c));
      if (a === undefined) continue;
      if (!a && !c.soldOut) colorUpdates.push({ id: productId, color: vkey(c), soldOut: true });
      if (a && c.soldOut) colorUpdates.push({ id: productId, color: vkey(c), soldOut: false });
    }
  }
  // Посилання з кольором, якого вже немає в картці (перейменували колір) —
  // у звіт, щоб не перевіряти "в нікуди".
  const orphanColorLines: string[] = [];
  for (const [productId, links] of linksByProduct) {
    const names = new Set((colorsById.get(productId) ?? []).map(vkey));
    for (const r of links) {
      if (r.color && !names.has(r.color)) {
        orphanColorLines.push(`❓ ${productLabel(productId)}: посилання постачальника для кольору «${r.color}», а такого кольору в картці немає`);
      }
    }
  }

  // 05.12.2026: готові набори (bundleItems) не мають власних посилань постачальника —
  // набір «в наявності», лише коли в наявності КОЖЕН компонент. Якщо наявність
  // якогось компонента в цьому прогоні не перевірялась (щогодинний режим — лише
  // вивантаження), набір не чіпаємо.
  type BundleCard = { id: string; price: number; oldPrice?: number | null; buyPrice: number; bundleItems?: { id: string; qty: number }[] };
  const bundleCards = (productsData as unknown as BundleCard[]).filter((p) => Array.isArray(p.bundleItems) && p.bundleItems.length > 0);
  for (const b of bundleCards) {
    const states = b.bundleItems!.map((c) => productAnyInStock.get(c.id));
    if (states.some((x) => x === undefined)) continue;
    productAnyInStock.set(b.id, states.every(Boolean));
  }

  const productsMetaById = new Map(
    (productsData as Array<{ id: string; isHidden?: boolean; hiddenReason?: string }>).map((p) => [p.id, p])
  );

  const toHide: string[] = [];
  const toUnhide: string[] = [];
  for (const [productId, anyInStock] of productAnyInStock) {
    const meta = productsMetaById.get(productId);
    if (!meta) continue;
    if (!anyInStock && !meta.isHidden) {
      toHide.push(productId);
    } else if (anyInStock && meta.isHidden && meta.hiddenReason === "out_of_stock") {
      toUnhide.push(productId);
    }
  }

  // ---- Закупка = найдешевший постачальник у наявності ----
  // ДОДАНО 01.11.2026 (правило Павла: "приоритетом всегда остается самая
  // низкая цена закупки"). Заказ і так іде найдешевшому (view
  // product_cheapest_supplier), а тут вирівнюємо під нього buyPrice у
  // каталозі, щоб маржа в центрі й на сайті була правдивою:
  //  - знайшовся дешевший постачальник / ціна впала → оновлюємо одразу;
  //  - ціна зросла в межах PRICE_INCREASE_THRESHOLD → теж оновлюємо (на
  //    таке пропозицію підняти ціну на сайті не створюємо);
  //  - зросла більше → не чіпаємо: це вирішує Павло через пропозицію ціни
  //    (вона оновить і закупку, і ціну на сайті).
  // Товари з розмірними варіантами (власні buyPrice у варіантах) не чіпаємо.
  const buyUpdates: BuyPriceUpdate[] = [];
  try {
    const { data: cheapestNow } = await supabase
      .from("product_cheapest_supplier")
      .select("product_id, supplier_name, supplier_price");
    const cheapestById = new Map(
      ((cheapestNow ?? []) as CheapestSupplierRow[]).map((r) => [r.product_id, r])
    );
    const hideSet = new Set(toHide);
    const unhideSet = new Set(toUnhide);
    for (const p of productsData as Array<Record<string, unknown>>) {
      const id = String(p.id);
      if (feedOnly && !feedProductIds.has(id)) continue; // щогодинний режим — лише товари з вивантаженням
      const visibleAfter = unhideSet.has(id) || (!p.isHidden && !hideSet.has(id));
      if (!visibleAfter) continue;
      if (JSON.stringify(Object.entries(p).filter(([k]) => k !== "buyPrice")).includes('"buyPrice"')) continue;
      const buy = Number(p.buyPrice);
      let c = cheapestById.get(id);
      // Товар з кольорами, у яких різна закупка (у LUGI мультиколір дешевший),
      // — закупка картки = найдорожчий із доступних кольорів, інакше маржа
      // решти кольорів виглядала б кращою, ніж є. Найдешевший постачальник
      // усередині кожного кольору — як і раніше.
      const avail = colorAvailability.get(id);
      if (avail && avail.size > 0) {
        let worst: CheapestSupplierRow | undefined;
        for (const [color, ok] of avail) {
          if (!ok) continue;
          const own = (linksByProduct.get(id) ?? []).filter((r) => r.color === color && stockOf(r) && r.price !== null);
          if (own.length === 0) continue;
          const best = own.reduce((a, b) => (Number(a.price) <= Number(b.price) ? a : b));
          if (!worst || Number(best.price) > Number(worst.supplier_price)) {
            worst = { product_id: id, supplier_name: supplierNameOf(best), supplier_price: Number(best.price) };
          }
        }
        if (worst) c = worst;
      }
      if (!c || !buy || buy <= 0) continue;
      const cheapest = Number(c.supplier_price);
      if (!Number.isFinite(cheapest) || cheapest <= 0) continue;
      if (Math.abs(cheapest - buy) < 0.5) continue;
      if (cheapest < buy * 0.3) continue; // підозріло дешево — краще перевірити руками
      if (cheapest < buy || cheapest / buy <= 1 + PRICE_INCREASE_THRESHOLD) {
        buyUpdates.push({ id, from: buy, to: cheapest, supplier: c.supplier_name });
      }
    }
  } catch (err) {
    console.error("[check-suppliers] buyPrice sync failed:", err instanceof Error ? err.message : err);
  }

  // ---- Автопідняття ціни до РРЦ з урахуванням -5% за повну оплату (02.12.2026) ----
  const rrcUpdates: RrcPriceUpdate[] = [];
  try {
    const rrcMax = new Map<string, { rrc: number; supplier: string }>();
    const nonRrc = new Set<string>();
    for (const r of scoped) {
      const supRaw = (r as unknown as { suppliers?: unknown }).suppliers;
      const sup = (Array.isArray(supRaw) ? supRaw[0] : supRaw) as { price_rule?: string | null } | null | undefined;
      if (sup?.price_rule !== "rrc") {
        nonRrc.add(r.product_id);
        continue;
      }
      if (!stockOf(r)) continue;
      const rrc = freshRetail.get(r.id) ?? (r.retail_price != null ? Number(r.retail_price) : null);
      if (!rrc || !(rrc > 0)) continue;
      const cur = rrcMax.get(r.product_id);
      if (!cur || rrc > cur.rrc) rrcMax.set(r.product_id, { rrc, supplier: supplierNameOf(r) });
    }
    for (const p of productsData as Array<Record<string, unknown>>) {
      const id = String(p.id);
      const hit = rrcMax.get(id);
      if (!hit || nonRrc.has(id)) continue;
      if (Array.isArray(p.sizes) && p.sizes.length > 0) continue; // розмірні ціни — вручну
      const price = Number(p.price);
      if (!(price > 0) || discountedUnitPrice(price) >= hit.rrc) continue;
      if (hit.rrc < price / 3 || hit.rrc > price * 3) continue; // підозрілий парсинг
      const to = minPriceForRrc(hit.rrc);
      const oldFrom = p.oldPrice != null ? Number(p.oldPrice) : null;
      const oldTo = oldFrom !== null && oldFrom > to ? oldFrom : ceilTo9(to * 1.3);
      rrcUpdates.push({ id, from: price, to, oldFrom, oldTo: oldTo === oldFrom ? null : oldTo, rrc: hit.rrc, supplier: hit.supplier });
    }
  } catch (err) {
    console.error("[check-suppliers] rrc auto-raise failed:", err instanceof Error ? err.message : err);
  }
  const rrcRaisedIds = new Set(rrcUpdates.map((u) => u.id));

  // 05.12.2026: закупка набору = сума закупок компонентів (з урахуванням оновлень вище)
  {
    const buyNow = new Map((productsData as Array<{ id: string; buyPrice?: number }>).map((p) => [p.id, Number(p.buyPrice)]));
    for (const u of buyUpdates) buyNow.set(u.id, u.to);
    for (const b of bundleCards) {
      const sum = b.bundleItems!.reduce((s, c) => s + (buyNow.get(c.id) ?? NaN) * c.qty, 0);
      if (!Number.isFinite(sum) || sum <= 0) continue;
      const rounded = Math.round(sum * 100) / 100;
      if (Math.abs(rounded - Number(b.buyPrice)) >= 0.5) buyUpdates.push({ id: b.id, from: Number(b.buyPrice), to: rounded, supplier: "сума компонентів набору" });
    }
  }

  const visibilityLines: string[] = [...orphanColorLines];
  const buyLines: string[] = [];
  if (toHide.length > 0 || toUnhide.length > 0 || buyUpdates.length > 0 || colorUpdates.length > 0 || rrcUpdates.length > 0) {
    const result = await applyVisibilityChangesToGitHub(toHide, toUnhide, buyUpdates, colorUpdates, rrcUpdates);
    for (const u of rrcUpdates) {
      visibilityLines.push(
        result.ok
          ? `🏷️ ${productLabel(u.id)}: РРЦ ${u.supplier} ${formatUAH(u.rrc)} — ціну піднято ${formatUAH(u.from)} → ${formatUAH(u.to)} (з -5% за повну оплату ${formatUAH(discountedUnitPrice(u.to))})`
          : `⚠️ ${productLabel(u.id)}: РРЦ ${formatUAH(u.rrc)}, ціну ${formatUAH(u.from)} → ${formatUAH(u.to)} НЕ піднято: ${result.message}`
      );
    }
    for (const u of colorUpdates) {
      visibilityLines.push(
        u.soldOut
          ? `🎨 ${productLabel(u.id)}: колір «${u.color}» закінчився — прибрано з вибору на сайті`
          : `🎨 ${productLabel(u.id)}: колір «${u.color}» знову є — повернено на сайт`
      );
    }
    for (const u of buyUpdates) {
      buyLines.push(
        `${u.to < u.from ? "⬇️" : "↗️"} ${productLabel(u.id)}: ${formatUAH(u.from)} → ${formatUAH(u.to)} (${u.supplier})`
      );
    }
    if (!result.ok && buyUpdates.length > 0 && toHide.length === 0 && toUnhide.length === 0 && colorUpdates.length === 0) {
      buyLines.push(`⚠️ Закупку НЕ оновлено: ${result.message}`);
    }
    for (const id of toHide) {
      visibilityLines.push(`🙈 Приховано з сайту (немає в наявності в жодного постачальника): ${productLabel(id)}`);
    }
    for (const id of toUnhide) {
      visibilityLines.push(`👁️ Повернено на сайт (знову є в наявності): ${productLabel(id)}`);
    }
    if (!result.ok) {
      visibilityLines.push(`⚠️ Зміни видимості НЕ застосовано: ${result.message}`);
    }
  }

  // ---- Пропозиції підняти ціну на сайті (тільки при зростанні) ----
  const proposalLines: string[] = [];
  if (!feedOnly) try {
    const { data: cheapest } = await supabase
      .from("product_cheapest_supplier")
      .select("product_id, supplier_name, supplier_price")
      .in("product_id", Array.from(activeProductIds));

    const { data: pending } = await supabase
      .from("price_proposals")
      .select("product_id")
      .eq("status", "pending");
    const pendingIds = new Set((pending ?? []).map((p: { product_id: string }) => p.product_id));

    const productsById = new Map(
      (productsData as Array<{ id: string; price: number; oldPrice: number | null; buyPrice: number }>).map((p) => [
        p.id,
        p,
      ])
    );

    const newProposals: Record<string, unknown>[] = [];

    for (const row of (cheapest ?? []) as CheapestSupplierRow[]) {
      const product = productsById.get(row.product_id);
      if (!product || !product.buyPrice || product.buyPrice <= 0) continue;
      if (pendingIds.has(row.product_id)) continue; // вже є невирішена пропозиція — не дублюємо

      const ratio = row.supplier_price / product.buyPrice;
      if (ratio <= 1 + PRICE_INCREASE_THRESHOLD) continue; // тільки зростання понад поріг

      const newBuyPrice = row.supplier_price;
      const newSitePrice = Math.round(product.price * ratio);
      const newOldPrice = product.oldPrice ? Math.round(product.oldPrice * ratio) : null;
      const pctChange = Math.round((ratio - 1) * 1000) / 10; // одна десята відсотка

      newProposals.push({
        product_id: row.product_id,
        product_name: productNameById.get(row.product_id) ?? row.product_id,
        supplier_name: row.supplier_name,
        old_buy_price: product.buyPrice,
        new_buy_price: newBuyPrice,
        old_site_price: product.price,
        new_site_price: newSitePrice,
        old_old_price: product.oldPrice,
        new_old_price: newOldPrice,
        pct_change: pctChange,
      });
    }

    // ---- Постачальники "за РРЦ" (LUGI, з 07.11.2026: "по луги мы работаем
    // только по ррц"). РРЦ = ціна на їхньому сайті для гостя (її й так читаємо
    // як роздрібну). Якщо наша ціна НИЖЧА за РРЦ — пропозиція підняти до РРЦ
    // (з 14.11.2026 продавати дорожче за РРЦ можна); закупка не змінюється.
    const proposedIds = new Set(newProposals.map((p) => String(p.product_id)));
    const rrcByProduct = new Map<string, { rrc: number; supplier: string }>();
    const nonRrcProducts = new Set<string>();
    for (const r of scoped) {
      const supRaw = (r as unknown as { suppliers?: unknown }).suppliers;
      const sup = (Array.isArray(supRaw) ? supRaw[0] : supRaw) as { price_rule?: string | null } | null | undefined;
      if (sup?.price_rule !== "rrc") {
        nonRrcProducts.add(r.product_id);
        continue;
      }
      if (!stockOf(r)) continue;
      const rrc = freshRetail.get(r.id) ?? (r.retail_price != null ? Number(r.retail_price) : null);
      if (!rrc || rrc <= 0) continue;
      const cur = rrcByProduct.get(r.product_id);
      // у різних кольорів РРЦ зазвичай однакова; якщо ні — беремо найвищу
      if (!cur || rrc > cur.rrc) rrcByProduct.set(r.product_id, { rrc, supplier: supplierNameOf(r) });
    }
    for (const [productId, { rrc, supplier }] of rrcByProduct) {
      if (nonRrcProducts.has(productId)) continue; // є інший постачальник — ціну не нав'язуємо
      if (pendingIds.has(productId) || proposedIds.has(productId) || rrcRaisedIds.has(productId)) continue;
      const product = productsById.get(productId);
      // 14.11.2026 (Павел): «на ррц мы только ориентир держим а продавать можем
      // и дороже» — пропонуємо підняти лише якщо наша ціна НИЖЧА за РРЦ.
      if (!product || !product.price || product.price >= rrc - 0.5) continue;
      if (rrc < product.price / 3 || rrc > product.price * 3) continue; // підозрілий парсинг
      const ratio = rrc / product.price;
      const newOld = product.oldPrice ? Math.max(Math.round(product.oldPrice * ratio), Math.round(rrc * 1.2)) : null;
      newProposals.push({
        product_id: productId,
        product_name: productNameById.get(productId) ?? productId,
        supplier_name: `${supplier} (РРЦ)`,
        old_buy_price: product.buyPrice,
        new_buy_price: product.buyPrice,
        old_site_price: product.price,
        new_site_price: rrc,
        old_old_price: product.oldPrice,
        new_old_price: newOld,
        pct_change: Math.round((ratio - 1) * 1000) / 10,
      });
    }

    // ---- 05.12.2026: набори і знижка за кількість — маржа нижче 35% ----
    // Набір: якщо закупка (сума компонентів) дає маржу < 35% — пропозиція підняти
    // ціну до закупка / 0,65 (вгору до …9), як і для звичайних товарів (кнопка в Telegram).
    // Ступені кількості: лише попередження в звіті — їх правимо вручну.
    {
      const buyNow = new Map((productsData as Array<{ id: string; buyPrice?: number }>).map((p) => [p.id, Number(p.buyPrice)]));
      for (const u of buyUpdates) buyNow.set(u.id, u.to);
      for (const b of bundleCards) {
        const buy = buyNow.get(b.id);
        if (!buy || !(b.price > 0) || pendingIds.has(b.id)) continue;
        if ((b.price - buy) / b.price >= MIN_MARGIN) continue;
        const to = ceilTo9(buy / (1 - MIN_MARGIN));
        newProposals.push({
          product_id: b.id,
          product_name: productNameById.get(b.id) ?? b.id,
          supplier_name: "набір (сума компонентів)",
          old_buy_price: b.buyPrice,
          new_buy_price: buy,
          old_site_price: b.price,
          new_site_price: to,
          old_old_price: b.oldPrice ?? null,
          new_old_price: b.oldPrice && b.oldPrice > to ? b.oldPrice : ceilTo9(to * 1.1),
          pct_change: Math.round((to / b.price - 1) * 1000) / 10,
        });
      }
      type TierCard = { id: string; price: number; qtyPrices?: number[]; qtyNextUnit?: number };
      for (const t of productsData as unknown as TierCard[]) {
        if (!Array.isArray(t.qtyPrices) || t.qtyPrices.length < 2) continue;
        const buy = buyNow.get(t.id);
        if (!buy) continue;
        const steps = t.qtyPrices.map((pr, i) => ({ qty: i + 1, price: pr }));
        if (t.qtyNextUnit) steps.push({ qty: 1, price: t.qtyNextUnit });
        const low = steps.filter((st) => (st.price - buy * st.qty) / st.price < MIN_MARGIN);
        if (low.length) {
          proposalLines.push(
            `⚠️ *${productNameById.get(t.id) ?? t.id}*: знижка за кількість дає маржу нижче 35% (закупка ${formatUAH(buy)}): ` +
              low.map((st) => `${st.qty === 1 && st.price === t.qtyNextUnit ? "кожна наступна" : `${st.qty} шт`} ${formatUAH(st.price)}`).join(", ") +
              ` — перегляньте ступені (qtyPrices).`
          );
        }
      }
    }

    if (newProposals.length > 0) {
      const { data: inserted, error: insertError } = await supabase
        .from("price_proposals")
        .insert(newProposals)
        .select("id, product_name, supplier_name, old_site_price, new_site_price, new_buy_price, pct_change");

      if (insertError) {
        console.error("[check-suppliers] price_proposals insert failed:", insertError.message);
      } else {
        for (const p of inserted ?? []) {
          const approveUrl = `${SITE_URL}/api/cron/price-proposal?id=${p.id}&action=approve${
            expected ? `&secret=${expected}` : ""
          }`;
          const rejectUrl = `${SITE_URL}/api/cron/price-proposal?id=${p.id}&action=reject${
            expected ? `&secret=${expected}` : ""
          }`;
          proposalLines.push(
            String(p.supplier_name).startsWith("набір")
              ? `📦 *${p.product_name}*: закупка компонентів зросла, маржа набору нижче 35% — підняти ціну ${formatUAH(Number(p.old_site_price))} → ${formatUAH(Number(p.new_site_price))}? ${proposalMarginNote(Number(p.new_site_price), Number(p.new_buy_price))} [Підтвердити](${approveUrl}) · [Пропустити](${rejectUrl})`
              : String(p.supplier_name).endsWith("(РРЦ)")
              ? `🏷️ *${p.product_name}*: РРЦ ${String(p.supplier_name).replace(" (РРЦ)", "")} ${formatUAH(Number(p.new_site_price))}, у нас ${formatUAH(Number(p.old_site_price))} — привести до РРЦ? [Підтвердити](${approveUrl}) · [Пропустити](${rejectUrl})`
              : `💡 *${p.product_name}* у ${p.supplier_name} подорожчав на ${p.pct_change}% — підняти нашу ціну ${formatUAH(Number(p.old_site_price))} → ${formatUAH(Number(p.new_site_price))}? ${proposalMarginNote(Number(p.new_site_price), Number(p.new_buy_price))} [Підтвердити](${approveUrl}) · [Пропустити](${rejectUrl})`
          );
        }
      }
    }
  } catch (err) {
    console.error("[check-suppliers] price proposal logic failed:", err instanceof Error ? err.message : err);
  }

  // ЗМІНЕНО 08.10.2026 (прохання Павла: "присылай отчеты новые каждый день
  // если изменений нет так и пишем") — раніше звіт у Telegram летів тільки
  // коли щось змінилось/не перевірилось, і мовчання в дні без подій можна
  // було сплутати зі збоєм крона. Тепер звіт іде щодня завжди (гілка "Без
  // змін — усе як учора" у sendTelegramReport вже була готова до цього),
  // крім ручних тестових викликів з ?notify=false.
  let siteLines: string[] = [];
  if (!feedOnly) try {
    siteLines = await buildDailySiteLines(supabase);
  } catch (err) {
    // Статистика не повинна зламати звіт про постачальників
    console.error("[check-suppliers] daily site stats failed:", err instanceof Error ? err.message : err);
  }

  if (notify && !feedOnly) {
    await sendTelegramReport(changes, failures, proposalLines, visibilityLines, checked, scoped.length, buyLines, siteLines);
  }
  // Щогодинний прогін пише в Telegram лише коли щось змінилось (наявність,
  // РРЦ, товар/колір сховано чи повернено) — без щогодинного спаму.
  if (notify && feedOnly && (visibilityLines.length > 0 || changes.length > 0)) {
    await sendTelegramText(
      ["⏱ *Щогодинна перевірка (вивантаження LUGI)*", "", ...changes.map((c) => `• ${c}`), "", ...visibilityLines].join("\n")
    );
  }

  return NextResponse.json({
    siteLines,
    scoped: scoped.length,
    checked,
    changes: changes.length,
    failures: failures.length,
    priceProposals: proposalLines.length,
    hidden: toHide,
    unhidden: toUnhide,
    colorUpdates,
    changeDetails: changes,
    failureDetails: failures,
  });
}
