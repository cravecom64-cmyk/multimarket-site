"use client";

import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { Footer } from "@/components/Footer";
import { InfiniteScrollRow } from "@/components/InfiniteScrollRow";
import {
  getHomepageSaleProducts,
  getAllProducts,
  categories,
  type Product,
} from "@/lib/products";
import { usePopularityMap, rankProducts } from "@/lib/popularityClient";
import { HomeHero } from "@/components/HomeHero";
import { getVisibleBundles } from "@/lib/products";

// 05.12.2026: «Готові набори на відключення від N ₴» — ціна з каталогу (найдешевший видимий набір)
const setsMin = getVisibleBundles("blackout")[0]?.price;
const setsFrom = setsMin ? setsMin.toLocaleString("uk-UA").replace(/[\s\u00A0\u202F]/g, "\u00A0") : null;
import { IconTruck, IconCard, IconReturn, IconShieldCheck } from "@/components/LineIcons";

// 06.12.2026 (Павел): ці гірлянди не показуємо в блоках головної (у каталозі лишаються),
// а на їхні місця ставимо набори і бестселер Роса-нитку 50 м (3 з 4 оплачених у листопаді).
const HOME_EXCLUDE = new Set(["ny24", "ny34", "ny10"]); // Кінський хвіст 640 LED, штора 3×3 192 LED, штора Роса 200 LED 3×2
// 08.12.2026 (Павел): + бюджетні штори за 259 ₴ – 3×3 м 300 LED (ny54) і 3×2 м 200 LED (ny56)
const HOME_PINS = ["bk56", "bk55", "ny21", "ny54", "ny56"]; // набір «Квартира», набір «Базовий», Роса-нитка 50 м 500 LED, штори

const homePins = (): Product[] =>
  HOME_PINS.map((id) => getAllProducts().find((p) => p.id === id)).filter((p): p is Product => !!p && !p.isHidden);

/** Прибирає виключені гірлянди; у «Акціях» закріплені товари стають першими (решта – у тому ж порядку). */
function withHomePins(list: Product[], pinFirst: boolean): Product[] {
  const pins = homePins();
  const pinIds = new Set(pins.map((p) => p.id));
  const rest = list.filter((p) => !HOME_EXCLUDE.has(p.id) && (!pinFirst || !pinIds.has(p.id)));
  return pinFirst ? [...pins, ...rest] : rest;
}

const saleProducts = withHomePins(getHomepageSaleProducts(), true);

// Реальні відгуки, скопійовані з products.json (той самий текст, що й на
// сторінках товарів) — щоб на головній не було фейкових відгуків під
// товари, яких у каталозі взагалі нема.

const trustItems = [
  { Icon: IconTruck, title: "Відправка 1-3 дні", desc: "Новою Поштою по всій Україні" },
  { Icon: IconCard, title: "−5% за оплату онлайн", desc: "Або оплата при отриманні від 300₴" },
  // 08.12.2026 (Павел): без «14 днів» і «без зайвих питань», плитка веде на /returns
  { Icon: IconReturn, title: "Обмін і повернення", desc: "", href: "/returns" },
  // 05.12.2026: замість «Перевіряємо кожен» — ми дропшип, товар відправляє постачальник.
  { Icon: IconShieldCheck, title: "Перевірені постачальники", desc: "Відправка зі складів в Україні" },
]

export default function HomePage() {

  // Живе ранжування "Топ продажів" — переглядів/кошика/покупок за 30 днів
  // (product_events у Supabase), з фолбеком на orderCount, поки даних
  // немає. Див. lib/popularityClient.ts.
  const popularityMap = usePopularityMap();
  const ranked = rankProducts(getAllProducts(), popularityMap);
  // виключені гірлянди не потрапляють і в «Найпопулярніше» – місце добирається наступним з рейтингу
  const topProducts = withHomePins(ranked, false).slice(0, 4);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Organization",
                name: "Multimarket",
                url: "https://www.multi-market.com.ua",
              },
              {
                "@type": "WebSite",
                name: "Multimarket",
                url: "https://www.multi-market.com.ua",
              },
            ],
          }),
        }}
      />
      {/* Головний екран (ТЗ Павла 05.12.2026): новорічний банер + блекаут,
          з 01.01.2027 — лише блекаут на всю ширину. Див. components/HomeHero.tsx. */}
      <HomeHero />

      {/* Акції */}
      <section className="mt-7 px-4">
        <div className="flex justify-between items-center">
          <h2 className="home-h2">Акції та спецціни</h2>
          <Link href="/sale" className="text-[11px] text-[#B7832F] font-semibold">
            Всі акції →
          </Link>
        </div>
        <p className="text-[11px] text-gray-400 mt-0.5">
          Встигни поки є. Кількість обмежена.
        </p>
        <InfiniteScrollRow
          items={saleProducts}
          keyFn={(product) => product.id}
          className="flex gap-2.5 mt-2.5 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-hide"
          renderItem={(product) => (
            <div className="w-[155px] flex-shrink-0 snap-start">
              <ProductCard
                id={product.id}
                slug={product.slug}
                name={product.name}
                category={product.category}
                categoryName={product.categoryName}
                price={product.price}
                oldPrice={product.oldPrice}
                emoji={product.emoji}
                image={product.image}
                rating={product.rating}
                reviewCount={product.reviewCount}
                orderCount={product.orderCount}
                badges={product.badges}
                externalLanding={product.externalLanding}
                inStock={product.inStock}
              />
            </div>
          )}
        />
      </section>

      {/* Блекаут — другий промо-банер. 05.12.2026: та сама темна палітра й
          бурштиновий акцент, що й головний екран (один стиль банерів). */}
      <div className="hero-card hero-card-bk mx-3 mt-6 rounded-2xl px-5 py-5 relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div>
            <div className="hero-eyebrow">Сезон відключень</div>
            <h2 className="text-[17px] font-extrabold text-white mt-1.5 leading-tight tracking-tight">
              {setsFrom ? <>Готові набори на відключення від {setsFrom}{"\u00A0"}₴</> : "Готуйся до блекауту заздалегідь"}
            </h2>
            <p className="text-[12px] text-white/65 mt-1.5 leading-relaxed">
              {setsFrom
                ? "Лампи в патрон, повербанк і ліхтар – дешевше, ніж окремо, однією посилкою."
                : "Павербанк + ліхтар – мінімальний набір на час відключень."}
            </p>
          </div>
          <Link href={setsFrom ? "/category/blackout#nabory" : "/category/blackout"} className="hero-btn hero-btn-ghost flex-shrink-0">
            {setsFrom ? "Обрати набір" : "Дивитись"}
          </Link>
        </div>
      </div>

      {/* Топ продажів */}
      <section className="mt-7 px-4">
        <h2 className="home-h2">Найпопулярніше</h2>
        <p className="text-[11px] text-gray-400 mt-0.5">Обирають найчастіше</p>
        <div className="grid grid-cols-2 gap-2.5 mt-2.5">
          {topProducts.map((product, i) => (
            <ProductCard
              key={product.id}
              id={product.id}
              slug={product.slug}
              name={product.name}
              category={product.category}
              categoryName={product.categoryName}
              price={product.price}
              oldPrice={product.oldPrice}
              emoji={product.emoji}
              image={product.image}
              rating={product.rating}
              reviewCount={product.reviewCount}
              orderCount={product.orderCount}
              badges={product.badges}
              rank={i + 1}
              externalLanding={product.externalLanding}
              inStock={product.inStock}
            />
          ))}
        </div>
      </section>

      {/* Каталог */}
      <section className="mt-7 px-4">
        <h2 className="home-h2">Каталог</h2>
        <div className="mt-2.5 flex flex-col gap-2">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className="home-cat rounded-xl px-5 py-4 flex justify-between items-center"
            >
              <div>
                <div className="text-[15px] font-bold text-white">{cat.name}</div>
                <div className="text-[10px] text-white/55 mt-0.5">
                  {cat.productCount} товарів
                </div>
              </div>
              <span className="text-[#F5C46B] text-lg" aria-hidden>→</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust Bar */}
      <div className="mx-3 mt-5 grid grid-cols-2 gap-2">
        {trustItems.map((item, i) => {
          const body = (
            <>
              <item.Icon className="w-5 h-5 mx-auto text-[#B7832F]" />
              <div className="text-[10px] font-bold mt-1">{item.title}</div>
              {item.desc && <div className="text-[9px] text-gray-400">{item.desc}</div>}
            </>
          );
          const cls = "bg-gray-50 rounded-lg p-3 text-center border border-gray-100";
          return "href" in item && item.href ? (
            <Link key={i} href={item.href} className={`${cls} block hover:bg-gray-100 transition-colors`}>
              {body}
            </Link>
          ) : (
            <div key={i} className={cls}>
              {body}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-5">
        <Footer />
      </div>
    </>
  );
}
