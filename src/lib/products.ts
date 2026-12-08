import productsData from "@/data/products.json";

export interface LandingFaq {
  q: string;
  a: string;
}

export interface LandingConfig {
  gradient: string;
  accentColor: string;
  heroTitle: string;
  heroSubtitle: string;
  problem: string;
  solution: string;
  socialProof?: string;
  faq: LandingFaq[];
  bundleWith: string[];
  urgency: string;
}

export interface ProductReview {
  name: string;
  city: string;
  daysAgo: number;
  rating: number;
  text: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryName: string;
  price: number;
  oldPrice: number | null;
  buyPrice: number;
  emoji: string;
  // Якщо false — товару немає в наявності у постачальника,
  // сайт показує позначку "Немає в наявності" і блокує замовлення
  inStock?: boolean;
  // Реальне фото товару (напр. з готового бренд-лендингу) — якщо задано,
  // картка показує його замість emoji-заглушки. Це ЗАВЖДИ перше/головне
  // фото каталогу (ProductCard, кошик тощо) — незалежно від images[] нижче.
  image?: string;
  // Додаткові фото для галереї на сторінці товару (свайп + мініатюри).
  // Показуються ТІЛЬКИ на /product/[slug], НЕ в картках каталогу. Якщо не
  // задано — сторінка товару показує один image, як і раніше. Порядок
  // важливий: перше зображення показується першим у галереї. Не дублюй
  // сюди сам image — компонент сам додає його першим слайдом.
  images?: string[];
  rating: number;
  reviewCount: number;
  orderCount: number;
  season: string;
  shortDesc: string;
  description: string;
  features: string[];
  specs: Record<string, string>;
  // Приховане службове поле для пошуку (НЕ показується покупцю ніде на
  // сайті) — старі/знайомі покупцям назви чи коди моделі, щоб пошук за
  // ними теж знаходив картку, навіть якщо в тексті картки їх більше немає.
  searchKeywords?: string;
  // Практичні поради з використання (комплектація, що треба докупити окремо,
  // як заряджати/підключати) — тільки факти з опису постачальника, без
  // вигадування. Рендериться окремим видимим блоком на сторінці товару.
  usageTips?: string[];
  // Техніка безпеки / застереження (захист від перевантаження, КЗ,
  // перегріву; вимоги до газового балона; батарейки не в комплекті тощо) —
  // теж тільки з опису постачальника. Показується з іконкою попередження.
  safetyNotes?: string[];
  // Розгорнуті розділи опису (SEO + відповіді покупцю), згорнуті за
  // замовчуванням через <details> — текст завжди є в HTML для Google.
  // body: міні-markdown — **жирний**, [текст](/внутрішнє-посилання),
  // рядки "• " = список, порожній рядок = новий абзац.
  details?: { title: string; body: string }[];
  // Вага з упаковкою, кг (для доставки в Merchant Center). Якщо нема — береться specs["Вага"].
  weightKg?: number;
  badges: string[];
  bundleWith?: string[];
  // Вручну підібрані СПРАВДІ схожі товари (той самий тип продукту чи
  // пряма альтернатива) — використовується в блоці "Схожі товари" замість
  // випадкового топу по замовленнях у категорії
  similarWith?: string[];
  // 05.12.2026: ручна заміна для ПРИХОВАНОГО товару (сторінка «тимчасово
  // недоступний»). Масив id — показуємо першими; [] — заміни немає, лише
  // посилання на розділ; поля немає — автопідбір (getHiddenReplacements).
  replacements?: string[];
  replacementsTitle?: string;
  replacementsNote?: string; // дрібний текст під заголовком блоку заміни
  // 05.12.2026: готовий набір — склад (id компонента + кількість). Закупка набору =
  // сума закупок компонентів; набір ховається, якщо будь-якого компонента немає.
  bundleItems?: { id: string; qty: number; label?: string }[];
  // 05.12.2026: знижка за кількість — ціна за 1, 2, 3 шт і ціна кожної наступної
  qtyPrices?: number[];
  qtyNextUnit?: number;
  // Кольорові варіанти товару — якщо задано, на сторінці товару показуються
  // свотчі вибору кольору, що перемикають фото. hex — колір кружечка-свотча,
  // image — головне (hero) фото товару саме в цьому кольорі. images —
  // опційна міні-галерея ЦЬОГО кольору (hero + спільні банери/деталі товару);
  // якщо не задано, використовується лише image. Масиви всіх кольорів мають
  // бути однакової довжини й порядку слайдів — інакше перемикання кольору
  // може "стрибнути" на інший слайд галереї.
  // soldOut — колір закінчився в постачальника (ставить і знімає щоранкова
  // перевірка /api/cron/check-suppliers). Такий колір не показується на
  // сайті; щойно він знову є — повертається сам.
  // wire / wireHex (з 10.11.2026, ідея Павла) — колір дроту гірлянди: варіанти
  // з різним дротом в одній картці, на сайті — окремий вибір «Колір дроту».
  colors?: ProductColor[];
  // Розмірні варіанти товару з РІЗНОЮ ціною (напр. довжина шланга, розмір
  // гамака) — якщо задано, на сторінці товару показується селектор розміру,
  // що перемикає price/oldPrice/buyPrice. Верхньорівневі price/oldPrice/
  // buyPrice товару завжди дублюють варіант з default:true (для каталогу,
  // ProductCard, схема.org — вони показують один товар без варіантів).
  // slug — унікальний суфікс варіанту для id товару в кошику
  // (`${product.id}__${slug}`), щоб різні розміри не зливались в один
  // рядок кошика.
  sizes?: {
    slug: string;
    label: string;
    price: number;
    oldPrice: number | null;
    buyPrice: number;
    default?: boolean;
  }[];
  landing?: LandingConfig;
  // Готовий бренд-лендинг товару (окрема сторінка в public/landing) — якщо задано,
  // картка товару і /product/[slug] ведуть туди замість стандартного шаблону
  externalLanding?: string;
  // Реальні написані відгуки — якщо порожньо/немає, сторінка товару показує
  // чесний стан "поки без відгуків" замість фейкового захардкодженого відгуку
  reviews?: ProductReview[];
  // "М'яке приховування" — товар прибирається з каталогу/категорій/головної/
  // sitemap/товарного фіда (Meta/Google), але залишається в products.json і
  // його сторінка /product/[slug] і далі відкривається за прямим посиланням
  // (щоб не втрачати індексацію Google). Використовується для сезонних
  // товарів поза сезоном (07.10.2026, запит Павла: влітку "вентилятор/
  // кондиціонер/комарі" актуальні, взимку — ні, а показувати їх у каталозі
  // поза сезоном штучно роздуває кількість товарів). Той самий прапорець
  // виключає товар і з щоденного моніторингу наявності/цін у постачальників
  // (/api/cron/check-suppliers) — немає сенсу перевіряти те, чого немає на
  // вітрині. Щоб повернути товар навесні — просто прибрати isHidden.
  isHidden?: boolean;
}

// Рейтинг і кількість оцінок рахуються ТІЛЬКИ з реальних відгуків (reviews[]).
// Статичні rating/reviewCount у products.json ігноруються (були вигадані).
// Немає відгуків → reviewCount = 0, і вітрина не показує зірки взагалі.
export type ProductColor = {
  name: string;
  hex: string;
  image: string;
  images?: string[];
  soldOut?: boolean;
  wire?: string;
  wireHex?: string;
};

// Назва варіанта для кошика, замовлення й прив'язки постачальника
// (product_suppliers.color): "Жовтий" або "Жовтий, зелений дріт".
export function variantLabel(c: { name: string; wire?: string }): string {
  return c.wire ? `${c.name}, ${c.wire.toLowerCase()} дріт` : c.name;
}

const products: Product[] = (productsData as unknown as Product[]).map((p) => {
  const real = p.reviews ?? [];
  const count = real.length;
  const avg = count
    ? Math.round((real.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10
    : 0;
  // Кольори, що закінчились, прибираємо з вибору. Якщо закінчився перший
  // (головний) колір — головним фото картки стає перший доступний.
  let colors = p.colors;
  let image = p.image;
  if (colors && colors.some((c) => c.soldOut)) {
    const available = colors.filter((c) => !c.soldOut);
    if (available.length > 0) {
      if (image === colors[0].image) image = available[0].image;
      colors = available;
    }
  }
  return { ...p, colors, image, rating: avg, reviewCount: count };
});

// Товари, видимі на вітрині (каталог/категорії/головна/sitemap/фід) —
// isHidden-товари виключені звідусіль, КРІМ прямого доступу за slug
// (getProductBySlug нижче навмисно читає сирий products[], а не цю
// функцію) — сторінка товару лишається доступною за посиланням.
function visibleProducts(): Product[] {
  return products.filter((p) => !p.isHidden);
}

export function getAllProducts(): Product[] {
  return visibleProducts();
}

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getProductsByCategory(category: string): Product[] {
  return visibleProducts().filter((p) => p.category === category);
}

export function getTopProducts(limit = 8): Product[] {
  return [...visibleProducts()]
    .sort((a, b) => b.orderCount - a.orderCount)
    .slice(0, limit);
}

export function getSaleProducts(): Product[] {
  return visibleProducts().filter((p) => p.oldPrice && p.oldPrice > p.price);
}

// Для блоку "Акції та спецціни" на головній (вузький горизонтальний ряд,
// перше, що бачить людина) — на відміну від /sale (де показуємо геть усі
// знижки), тут навмисно звужуємо до того, що актуально зараз і найближчі
// 2-3 місяці: категорії "Блекаут" і "Новий рік" (завжди доречні в цей
// період) + найпопулярніші товари з інших категорій. Відверто летні/не по
// сезону товари (городні насадки, гамаки, садові LED-ліхтарі тощо —
// season "Весна-Літо-Осінь" / "Літо" / "Літо-Осінь") прибираємо звідси,
// лишаючи їх тільки на /sale і в каталозі. (Правка 10.11.2026 на прохання
// Павла — до цього блок просто показував усі товари зі знижкою поспіль, і
// туди потрапляли явно не по сезону позиції.)
const OFF_SEASON = new Set(["Весна-Літо-Осінь", "Літо", "Літо-Осінь"]);

export function getHomepageSaleProducts(): Product[] {
  const inSeason = getSaleProducts().filter((p) => !OFF_SEASON.has(p.season));

  const priority = inSeason
    .filter((p) => p.category === "blackout" || p.category === "newyear")
    .sort((a, b) => b.orderCount - a.orderCount);

  const topSellers = inSeason
    .filter((p) => p.category !== "blackout" && p.category !== "newyear")
    .sort((a, b) => b.orderCount - a.orderCount);

  return [...priority, ...topSellers];
}

export function getRelatedProducts(product: Product, limit = 4): Product[] {
  // Пріоритет — вручну підібрані справді схожі товари (той самий тип
  // продукту: інший гамак, інший вентилятор, інший блендер тощо), а не
  // просто топ-продажі в тій самій категорії.
  const curated = (product.similarWith ?? [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => !!p && p.id !== product.id && !p.isHidden);

  if (curated.length >= limit) return curated.slice(0, limit);

  // Якщо є хоча б один кураторський збіг — довіряємо йому і НЕ розбавляємо
  // випадковим топ-продажем з категорії: деякі категорії (напр. "home")
  // містять товари абсолютно різних типів (кондиціонер, блендер, лампа...),
  // тож "топ по замовленнях у категорії" може підсунути зовсім не схожий
  // товар (напр. блендер під кондиціонером). Добираємо філлером лише коли
  // куратор взагалі нічого не задав для цього товару.
  if (curated.length > 0) return curated;

  // similarWith: [] (порожній масив, а не відсутнє поле) означає "куратор
  // свідомо перевірив і не знайшов жодного справді схожого товару в
  // каталозі" (напр. останній товар свого типу лишився сам) — тоді чесно
  // не показуємо блок "Схожі товари" замість того, щоб підсовувати
  // випадковий топ-продаж з категорії.
  if (product.similarWith && product.similarWith.length === 0) return [];

  const filler = visibleProducts()
    .filter((p) => p.id !== product.id && p.category === product.category)
    .sort((a, b) => b.orderCount - a.orderCount);

  return filler.slice(0, limit);
}

export function getCrossSellProducts(product: Product, limit = 4): Product[] {
  // Пріоритет — вручну підібрані логічно сумісні товари (bundleWith):
  // те, що реально доповнює обраний товар, а не випадковий топ з інших категорій.
  const curated = (product.bundleWith ?? [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => !!p && p.id !== product.id && !p.isHidden);

  // 14.11.2026 (запит Павла — блок радив лампі купити разом садові
  // рукавички й машинку для катишків): раніше без bundleWith товар
  // отримував філлер — топ-продаж з ІНШОЇ категорії, і це означало
  // буквально будь-що, бо жодна формула з категорії й продажів не
  // замінює реальне смислове поєднання товарів. Тепер без курації блок
  // просто не показується (crossSell.length === 0 — ProductPageClient
  // ховає секцію), чесніше за випадкову пару. Додаючи новий товар —
  // не забути проставити йому bundleWith у products.json, інакше "З цим
  // купують" для нього не з'явиться.
  return curated.slice(0, limit);
}

// ВИПРАВЛЕНО 24.11.2026 (аудит сайту, п.1): ця функція віддавала товари з
// bundleWith БЕЗ жодної фільтрації прихованих/відсутніх у наявності товарів —
// на відміну від getCrossSellProducts() вище, яка це вже робить. Через це
// кнопка "🎁 Взяти все разом" на 20 з 71 картки (напр. лампа Intelligent —
// bk33) пропонувала докупити товари, яких більше немає в продажу (Veger S22,
// Andes Mini UPS), і сервер відхиляв замовлення з помилкою "товар недоступний".
// Одноразове чищення bundleWith в даних (01.11.2026, 746cff5) вже вирішувало
// це один раз, але проблема повернулась, бо нові товари й далі ховають через
// адмінку — тому цього разу фільтр ставимо прямо у функції, щоб він діяв
// завжди, а не лише на момент чищення даних.
export function getBundleProducts(ids: string[]): Product[] {
  return ids
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => !!p && !p.isHidden && p.inStock !== false);
}

export const categories = [
  {
    slug: "home",
    name: "Дім і затишок",
    emoji: "🏠",
    gradient: "from-[#2D3748] to-[#4A5568]",
    productCount: visibleProducts().filter((p) => p.category === "home").length,
  },
  {
    slug: "garden",
    name: "Сад і подвір'я",
    emoji: "🌿",
    gradient: "from-[#1B4332] to-[#2D6A4F]",
    productCount: visibleProducts().filter((p) => p.category === "garden").length,
  },
  {
    slug: "pets",
    name: "Улюбленцям",
    emoji: "🐾",
    gradient: "from-[#4A1D6A] to-[#7C3AED]",
    productCount: visibleProducts().filter((p) => p.category === "pets").length,
  },
  {
    slug: "blackout",
    name: "Блекаут",
    emoji: "🔦",
    gradient: "from-[#18181B] to-[#F59E0B]",
    productCount: visibleProducts().filter((p) => p.category === "blackout").length,
  },
  {
    slug: "newyear",
    name: "Новорічні товари",
    emoji: "🎄",
    gradient: "from-[#14532D] to-[#B91C1C]",
    productCount: visibleProducts().filter((p) => p.category === "newyear").length,
  },
];

// Вага товару в кг: явне поле weightKg або розбір specs["Вага"]
// ("270 г", "1,9 кг", "456 г (з упаковкою)"). null — якщо невідомо.
export function getWeightKg(p: Product): number | null {
  if (typeof p.weightKg === "number") return p.weightKg;
  const raw = p.specs?.["Вага"];
  if (!raw) return null;
  const m = String(raw).replace(",", ".").match(/([\d.]+)\s*(кг|г)/i);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (!isFinite(v)) return null;
  return m[2].toLowerCase() === "кг" ? v : v / 1000;
}


// ==================== Заміна для прихованого товару (05.12.2026, ТЗ Павла) ====================
// Ключові слова типу товару — за ними автопідбір шукає «той самий тип».
// Порядок важливий: специфічніші типи — раніше («знищувач комарів … лампа-пастка» — не лампа,
// «радіо-ліхтар» — радіо).
const TYPE_KEYWORDS = [
  "комар", "вичісув", "радіо", "зарядна станція", "дбж", "повербанк", "павербанк", "сонячна панель", "камін", "ялинк",
  "гірлянд", "нічник", "лампа", "ліхтар", "вентилятор", "кондиціонер", "обігрівач", "свічк", "ваги",
  "рукавичк", "гамак", "шланг", "обприскувач", "мийка високого тиску", "щітк", "дозатор", "блендер", "простирадло",
];
const typeOf = (name: string) => {
  const n = name.toLowerCase();
  return TYPE_KEYWORDS.find((k) => n.includes(k)) ?? null;
};
const available = (p: Product) => !p.isHidden && p.inStock !== false;

export function getHiddenReplacements(product: Product, limit = 4): { title: string; note?: string; items: Product[] } {
  const defaultTitle = "Схожі товари в наявності";
  // 1) ручна заміна
  if (Array.isArray(product.replacements)) {
    const manual = product.replacements
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => !!p && p.id !== product.id && available(p))
      .slice(0, limit);
    if (manual.length > 0 || product.replacements.length === 0) {
      return { title: product.replacementsTitle || defaultTitle, note: product.replacementsNote, items: manual };
    }
    // усі ручні заміни теж зникли — падаємо в автопідбір
  }
  // 2) автопідбір: лише товари того самого типу (ключове слово в назві), найближчі за ціною.
  // Добір «та сама категорія ±50% ціни» (п.3 ТЗ) вимкнено: на живих даних він підсовував
  // випадкові товари (вентилятор → швабра, бант → гірлянда-штора). Немає того ж типу —
  // показуємо лише посилання на розділ.
  const pool = visibleProducts().filter((p) => p.id !== product.id && available(p));
  const type = typeOf(product.name);
  const out: Product[] = type
    ? pool
        .filter((p) => typeOf(p.name) === type || p.name.toLowerCase().includes(type))
        .sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    : [];
  return { title: defaultTitle, items: out.slice(0, limit) };
}


// ==================== Готові набори (05.12.2026) ====================
export function isBundle(p: Product): boolean {
  return Array.isArray(p.bundleItems) && p.bundleItems.length > 0;
}
/** Склад набору: товар-компонент + кількість (лише ті, що є в каталозі). */
export function getBundleComponents(p: Product): { product: Product; qty: number; label: string }[] {
  return (p.bundleItems ?? [])
    .map((b) => {
      const product = products.find((x) => x.id === b.id);
      return { product, qty: b.qty, label: b.label ?? product?.name ?? b.id };
    })
    .filter((x): x is { product: Product; qty: number; label: string } => !!x.product);
}
/** Сума цін компонентів окремо (за поточними цінами каталогу). */
export function bundleSeparateTotal(p: Product): number {
  return getBundleComponents(p).reduce((s, c) => s + c.product.price * c.qty, 0);
}
/** Видимі набори, у які входить товар. */
export function getBundlesContaining(productId: string): Product[] {
  return visibleProducts().filter((p) => isBundle(p) && p.bundleItems!.some((b) => b.id === productId));
}
export function getVisibleBundles(category?: string): Product[] {
  return visibleProducts()
    .filter((p) => isBundle(p) && (!category || p.category === category))
    .sort((a, b) => a.price - b.price);
}
/** «Набір на відключення: Базовий» → «Набір «Базовий»». */
export function bundleShortName(p: Product): string {
  const m = p.name.match(/^Набір[^:]*:\s*(.+)$/);
  return m ? `Набір «${m[1]}»` : p.name;
}
