"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useState, useMemo } from "react";
import { ProductCard } from "@/components/ProductCard";
import { Footer } from "@/components/Footer";
import { InfiniteScrollRow } from "@/components/InfiniteScrollRow";
import Image from "next/image";
import { getProductsByCategory, categories, getCrossSellProducts, isBundle, getBundleComponents, bundleSeparateTotal, bundleShortName } from "@/lib/products";
import { usePopularityMap, rankProducts } from "@/lib/popularityClient";
import { renderDetailBody } from "@/lib/detailBody";
import { FREE_SHIPPING_FROM } from "@/lib/checkout";
import categoryGuides from "@/data/category-guides.json";

type CategoryGuide = { title: string; sections: { title: string; body: string }[] };
const guides = categoryGuides as Record<string, CategoryGuide>;

type SortMode = "popular" | "cheap" | "expensive";

const categoryMeta: Record<
  string,
  { subtitle: string; promo?: string; promoSub?: string }
> = {
  home: {
    subtitle: "Нічники, кухня, організація, декор",
  },
  garden: {
    subtitle: "Solar фонарі, декор, антимоскітне, меблі",
  },
  pets: {
    subtitle: "Грумінг, іграшки, гігієна, прогулянки",
  },
    blackout: {
          subtitle: "Аварійні лампи, ліхтарі, повербанки – готові до відключень",
    },
  newyear: {
    subtitle: "Прикраси, гірлянди, подарунки – усе до Нового року й Різдва",
  },
};

export function CategoryPageClient() {
  const params = useParams();
  const slug = params.slug as string;
  const [sort, setSort] = useState<SortMode>("popular");
  // Живе ранжування "🔥 Популярне" — перегляди/кошик/покупки за 30 днів
  // (Supabase product_events), з фолбеком на orderCount, поки даних немає.
  const popularityMap = usePopularityMap();

  const category = categories.find((c) => c.slug === slug);
  const meta = categoryMeta[slug];
  // 05.12.2026: готові набори — окремим блоком над товарами, у сітці їх не дублюємо
  const allInCategory = getProductsByCategory(slug);
  const sets = allInCategory.filter((p) => isBundle(p)).sort((a, b) => a.price - b.price);
  const products = allInCategory.filter((p) => !isBundle(p));

  const sorted = useMemo(() => {
    const arr = [...products];
    switch (sort) {
      case "cheap":
        return arr.sort((a, b) => a.price - b.price);
      case "expensive":
        return arr.sort((a, b) => b.price - a.price);
      default:
        return rankProducts(arr, popularityMap);
    }
  }, [products, sort, popularityMap]);

  // Cross-sell: products from OTHER categories
  const crossSell = products[0] ? getCrossSellProducts(products[0], 4) : [];


  if (!category) {
    return (
      <div className="px-4 py-20 text-center">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg font-bold">Категорію не знайдено</div>
        <Link
          href="/"
          className="inline-block mt-4 text-emerald-500 font-semibold text-sm"
        >
          ← На головну
        </Link>
      </div>
    );
  }

  const sortButtons: { mode: SortMode; label: string }[] = [
    { mode: "popular", label: "🔥 Популярне" },
    { mode: "cheap", label: "💰 Дешевше" },
    { mode: "expensive", label: "💎 Дорожче" },
  ];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Головна",
        item: "https://www.multi-market.com.ua",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: category.name,
        item: `https://www.multi-market.com.ua/category/${category.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {/* Category Hero */}
      <div
        className={`mx-3 mt-3 rounded-2xl bg-gradient-to-br ${category.gradient} px-5 py-6`}
      >
        <h1 className="text-[22px] font-extrabold text-white leading-tight">
          {category.emoji} {category.name}
        </h1>
        <div className="text-[11px] text-white/60 mt-1.5">
          {products.length} товарів · {meta?.subtitle}
        </div>
      </div>

      {/* Promo Banner (лише якщо для категорії задано промо) */}
      {meta?.promo && (
        <div className="mx-3 mt-3 bg-gradient-to-r from-amber-500 to-amber-600 rounded-xl px-4 py-3 flex justify-between items-center">
          <div>
            <div className="text-xs font-extrabold text-white">
              {meta.promo}
            </div>
            <div className="text-[10px] text-white/80 mt-0.5">
              {meta.promoSub}
            </div>
          </div>
          <span className="text-white text-base">→</span>
        </div>
      )}

      {/* 05.12.2026: «Готові набори» — першими, над товарами */}
      {sets.length > 0 && (
        <section id="nabory" className="px-3 mt-4 scroll-mt-28">
          <h2 className="text-[15px] font-extrabold">Готові набори</h2>
          <p className="text-[13px] text-gray-700 mt-0.5 leading-snug">Усе потрібне на відключення однією посилкою – дешевше, ніж окремо</p>
          <div className="mt-2.5 flex flex-col gap-2.5">
            {sets.map((b) => {
              const sep = bundleSeparateTotal(b);
              return (
                <Link key={b.id} href={`/product/${b.slug}`} className="flex gap-3 rounded-xl border border-gray-100 bg-gray-50 p-2.5">
                  <div className="relative w-24 h-24 flex-shrink-0 rounded-lg overflow-hidden bg-white">
                    {b.image && <Image src={b.image} alt={b.name} fill sizes="96px" className="object-cover" />}
                    {/* 08.12.2026 (Павел): економія – бейджем на фото, у гривнях */}
                    {sep > b.price && (
                      <span className="absolute top-1 left-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-white whitespace-nowrap">
                        {`−${sep - b.price}\u00A0₴`}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-extrabold leading-tight">{bundleShortName(b)}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">{b.shortDesc}</div>
                    <div className="text-[11px] text-gray-600 mt-1 line-clamp-3">
                      {getBundleComponents(b).map(({ qty, label }) => `${qty} × ${label}`).join(" · ")}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                      <span className="text-[16px] font-black text-red-500">{b.price}₴</span>
                      {sep > b.price && (
                        <span className="text-[11px] text-gray-400">Окремо: <span className="line-through">{sep}₴</span></span>
                      )}
                      {/* 08.12.2026: набір від 2 000 ₴ – доставка безкоштовна (поріг – до знижки) */}
                      {b.price >= FREE_SHIPPING_FROM && (
                        <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">🚚 Безкоштовна доставка</span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Sort Bar */}
      <div className="flex gap-1.5 px-3 mt-3 overflow-x-auto scrollbar-hide">
        {sortButtons.map((btn) => (
          <button
            key={btn.mode}
            onClick={() => setSort(btn.mode)}
            className={`px-3.5 py-1.5 rounded-full text-[10px] font-semibold whitespace-nowrap transition-colors ${
              sort === btn.mode
                ? "bg-gray-900 text-white"
                : "bg-gray-100 text-gray-500"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Products Grid */}
      <div className="grid grid-cols-2 gap-2.5 px-3 mt-3">
        {sorted.map((product, i) => (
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
            rank={sort === "popular" ? i + 1 : undefined}
            inStock={product.inStock}
            externalLanding={product.externalLanding}
          />
        ))}
      </div>

      {/* Гайд "Як обрати": під товарами, всі розділи згорнуті (<details>),
          щоб не заважати покупці, але текст завжди є в HTML для Google та ІІ. */}
      {guides[slug] && (
        <div className="px-4 mt-6">
          <h2 className="text-[13px] font-extrabold">{guides[slug].title}</h2>
          <div className="mt-2 space-y-2">
            {guides[slug].sections.map((sec, i) => (
              <details key={i} className="group border border-gray-200 rounded-xl overflow-hidden">
                <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3.5 py-3 flex justify-between items-center">
                  <h3 className="text-[12px] font-bold">{sec.title}</h3>
                  <span className="text-sm text-gray-400 group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <div
                  className="px-3.5 pb-3 text-[11px] text-gray-700 leading-relaxed [&_strong]:font-bold [&_p]:mt-1.5 [&_ul]:mt-1.5 [&_li]:mt-1 [&_a]:text-emerald-600 [&_a]:font-semibold"
                  dangerouslySetInnerHTML={{ __html: renderDetailBody(sec.body) }}
                />
              </details>
            ))}
          </div>
        </div>
      )}

      {/* Cross-sell from other categories */}
      {crossSell.length > 0 && (
        <div className="px-4 mt-6">
          <h3 className="text-[13px] font-extrabold">
            🛍 Також дивляться
          </h3>
          <InfiniteScrollRow
            items={crossSell}
            keyFn={(p) => p.id}
            className="flex gap-2 mt-2 overflow-x-auto pb-2 scrollbar-hide"
            renderItem={(p) => (
              <div className="w-[140px] flex-shrink-0">
                <ProductCard
                  id={p.id}
                  slug={p.slug}
                  name={p.name}
                  category={p.category}
                  categoryName={p.categoryName}
                  price={p.price}
                  oldPrice={p.oldPrice}
                  emoji={p.emoji}
                  image={p.image}
                  rating={p.rating}
                  reviewCount={p.reviewCount}
                  orderCount={p.orderCount}
                  badges={p.badges}
                  externalLanding={p.externalLanding}
                  inStock={p.inStock}
                />
              </div>
            )}
          />
        </div>
      )}

      {/* Other categories */}
      <div className="px-4 mt-6">
        <h3 className="text-[13px] font-extrabold">📂 Інші категорії</h3>
        <div className="mt-2 flex flex-col gap-2">
          {categories
            .filter((c) => c.slug !== slug)
            .map((cat) => (
              <Link
                key={cat.slug}
                href={`/category/${cat.slug}`}
                className={`bg-gradient-to-r ${cat.gradient} rounded-xl px-4 py-3 flex justify-between items-center`}
              >
                <div>
                  <div className="text-sm font-bold text-white">
                    {cat.emoji} {cat.name}
                  </div>
                  <div className="text-[10px] text-white/50">
                    {cat.productCount} товарів
                  </div>
                </div>
                <span className="text-white">→</span>
              </Link>
            ))}
        </div>
      </div>

      <div className="mt-5">
        <Footer />
      </div>
    </>
  );
}
