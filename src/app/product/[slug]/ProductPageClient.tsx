"use client";

import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useCart } from "@/components/CartProvider";
import { ProductCard } from "@/components/ProductCard";
import { Footer } from "@/components/Footer";
import { InfiniteScrollRow } from "@/components/InfiniteScrollRow";
import { trackViewContent } from "@/lib/pixel";
import { trackViewContent as trackViewContentGA4 } from "@/lib/ga4";
import { PROMO, isPromoActive } from "@/lib/promo";

import { renderDetailBody } from "@/lib/detailBody";
import {
  getAllProducts,
  getProductBySlug,
  getRelatedProducts,
  getCrossSellProducts,
  getBundleProducts,
  getHiddenReplacements,
  variantLabel,
  isBundle,
  getBundleComponents,
  bundleSeparateTotal,
  getBundlesContaining,
  bundleShortName,
} from "@/lib/products";
import { codDeposit, lineTotal, payLineTotal, qtyTiers, FREE_SHIPPING_FROM } from "@/lib/checkout";

export function ProductPageClient() {
  const params = useParams();
  const slug = params.slug as string;
  const product = getProductBySlug(slug);
  const { addItem, setIsCartOpen } = useCart();
  const [selectedColor, setSelectedColor] = useState(0);
  // 05.12.2026: обрана ступінь кількості (товари з qtyPrices — лампи AY-914 / AY-915)
  const [tierQty, setTierQty] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedSizeIndex, setSelectedSizeIndex] = useState(() => {
    const idx = product?.sizes?.findIndex((s) => s.default);
    return idx && idx >= 0 ? idx : 0;
  });
  const galleryScrollRef = useRef<HTMLDivElement>(null);
  const gallerySlideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lightboxScrollRef = useRef<HTMLDivElement>(null);
  const lightboxSlideRefs = useRef<(HTMLDivElement | null)[]>([]);

  // ViewContent для будь-якого варіанту сторінки товару (включно з
  // externalLanding — трекаємо ПЕРЕД редіректом, нижче).
  useEffect(() => {
    if (!product) return;
    trackViewContent({ id: product.id, name: product.name, price: product.price, category: product.categoryName });
    trackViewContentGA4({ id: product.id, name: product.name, price: product.price, category: product.categoryName });
    if (product.externalLanding) {
      window.location.href = product.externalLanding;
    }
  }, [product]);

  if (!product) {
    return (
      <div className="px-4 py-20 text-center">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg font-bold">Товар не знайдено</div>
        <Link
          href="/"
          className="inline-block mt-4 text-emerald-500 font-semibold text-sm"
        >
          ← На головну
        </Link>
      </div>
    );
  }

  // Товар існує, але прихований (нема в наявності / постачальник зліг / на
  // перевірці) — пряме посилання на стару картку не повинно давати оформити
  // замовлення. Показуємо "недоступний" замість повної сторінки з кнопкою
  // купівлі. (Інцидент 03.11.2026, див. order/route.ts — там те саме
  // перевіряється ще раз на сервері, це лише для UX.)
  if (product.isHidden) {
    // Сам прихований товар не продаємо (кнопки купівлі немає), але людина,
    // що прийшла за старим посиланням (Google, ChatGPT), бачить схожі
    // товари з наявності замість глухого кута.
    // 05.12.2026 (ТЗ Павла): назва й приглушене фото товару над плашкою;
    // заміна — ручна (products.json → replacements) або автопідбір того ж
    // типу товару; нічого схожого — лише посилання на розділ.
    const { title: altTitle, note: altNote, items: hiddenAlternatives } = getHiddenReplacements(product, 4);
    return (
      <div className="px-4 pt-6 pb-20">
        <div className="flex items-center gap-3">
          {product.image && (
            <div className="relative w-24 h-24 flex-shrink-0 rounded-xl overflow-hidden bg-gray-100">
              <Image
                src={product.image}
                alt={product.name}
                fill
                sizes="96px"
                className="object-cover grayscale opacity-60"
              />
            </div>
          )}
          <h1 className="text-[15px] font-bold leading-snug text-gray-500">{product.name}</h1>
        </div>
        <div className="mt-4 rounded-xl bg-gray-50 border border-gray-100 px-4 py-4 text-center">
          <div className="text-base font-bold">Цей товар тимчасово недоступний</div>
          <div className="text-[13px] text-gray-500 mt-1">
            Можливо, він закінчився у постачальника або ми його оновлюємо.
          </div>
        </div>
        {hiddenAlternatives.length > 0 && (
          <div className="mt-6">
            <div className="text-[14px] font-extrabold leading-snug">{altTitle}</div>
            {altNote && <div className="text-[12px] text-gray-500 mt-0.5">{altNote}</div>}
            <div className="grid grid-cols-2 gap-2 mt-2.5">
              {hiddenAlternatives.map((p) => (
                <ProductCard
                  key={p.id}
                  id={p.id}
                  slug={p.slug}
                  name={p.name}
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
              ))}
            </div>
          </div>
        )}
        <div className="text-center">
          <Link
            href={`/category/${product.category}`}
            className="inline-block mt-5 text-emerald-600 font-semibold text-sm"
          >
            ← {product.categoryName}: усі товари
          </Link>
        </div>
      </div>
    );
  }

  // Готовий бренд-лендинг (окрема сторінка) — редірект виконує useEffect
  // вище (після трекінгу ViewContent), тут просто нічого не рендеримо.
  if (product.externalLanding) {
    return null;
  }

  const related = getRelatedProducts(product, 4);
  const crossSell = getCrossSellProducts(product, 4);
  const bundleItems = product.bundleWith ? getBundleProducts(product.bundleWith) : [];

  // Розмірний варіант (якщо є) перекриває price/oldPrice/id товару всюди
  // нижче — каталожні product.price/oldPrice лишаються лише дефолтним
  // фолбеком (напр. для JSON-LD, поки варіант не вибрано).
  const hasSizes = Boolean(product.sizes && product.sizes.length > 0);
  const activeSize = hasSizes ? product.sizes![selectedSizeIndex] ?? product.sizes![0] : undefined;
  const effectivePrice = activeSize ? activeSize.price : product.price;
  // 05.12.2026: готовий набір — закреслена ціна = сума компонентів окремо за
  // поточними цінами каталогу (а не збережене число, яке могло застаріти).
  const isSet = isBundle(product);
  const setComponents = isSet ? getBundleComponents(product) : [];
  const setSeparate = isSet ? bundleSeparateTotal(product) : 0;
  const effectiveOldPrice = isSet
    ? setSeparate > effectivePrice
      ? setSeparate
      : null
    : activeSize
      ? activeSize.oldPrice
      : product.oldPrice;
  const cartItemId = activeSize ? `${product.id}__${activeSize.slug}` : product.id;
  // 05.12.2026: знижка за кількість (lib/checkout qtyTiers)
  const tiers = activeSize ? null : qtyTiers(product.id);
  const buyQty = tiers ? tierQty : 1;
  const lineNow = tiers ? lineTotal({ id: product.id, price: effectivePrice, quantity: buyQty }) : effectivePrice;
  const lineOld = effectiveOldPrice ? effectiveOldPrice * buyQty : null;
  // 06.12.2026 (Павел): замість «−5%» — підсумкова сума при повній оплаті (як у чекауті)
  const fullPayNow = payLineTotal({ id: product.id, price: effectivePrice, quantity: buyQty });
  const setsWithThis = isSet ? [] : getBundlesContaining(product.id);

  // ДОДАНО 24.11.2026 (запит Павла, гіпотеза #2 контекстолога): прозорість
  // передоплати — показуємо умову оплати вже на картці товару, а не тільки
  // в момент оформлення. Рахуємо через getPaymentSplit() (те саме джерело
  // правди, що й на чекауті), а не через окремий хардкод "від 300₴" — так
  // текст автоматично лишається правильним і для VIBER-SHOP товарів
  // (forceFullPayment) і для рідкісного випадку, коли маржа обмежує депозит
  // нижче стандартних 200₴.
  const singleItemForPayment = [{ id: cartItemId, price: effectivePrice, quantity: buyQty }];
  // З 28.11.2026: −5% за повну онлайн-оплату + чи доступна оплата при отриманні.
  const cardCodDeposit = codDeposit(singleItemForPayment);

  const discount = effectiveOldPrice
    ? Math.round(((effectiveOldPrice - effectivePrice) / effectiveOldPrice) * 100)
    : 0;
  const savings = effectiveOldPrice ? effectiveOldPrice - effectivePrice : 0;
  const FREE_SHIPPING = FREE_SHIPPING_FROM; // від суми ДО знижки −5%
  const remaining = Math.max(0, FREE_SHIPPING - lineNow);
  const hasColors = product.colors && product.colors.length > 0;
  const activeImage = hasColors ? product.colors![selectedColor].image : product.image;
  // Галерея з декількох фото. Для товару з кольорами — це фото ЦЬОГО
  // кольору (власне hero + спільні для товару банери/деталі, якщо задані
  // у colors[i].images); інакше — product.image + product.images[].
  // Важливо: масиви по кожному кольору мають однакову довжину й порядок
  // слайдів, щоб при перемиканні кольору (selectedImage НЕ скидається,
  // див. свотчі нижче) користувач лишався на тому самому "слайді" (напр.
  // фото коробки), а не стрибав назад на hero — фото не "стрибають".
  const galleryImages = hasColors
    ? (() => {
        const c = product.colors![selectedColor];
        const imgs = c.images && c.images.length > 0 ? c.images : [c.image];
        return Array.from(new Set(imgs.filter((img): img is string => Boolean(img))));
      })()
    : product.images && product.images.length > 0
      ? Array.from(
          new Set([product.image, ...product.images].filter((img): img is string => Boolean(img)))
        )
      : undefined;
  // Фото, доступні для повноекранного перегляду (лайтбокс) — та сама
  // галерея, або єдине activeImage, якщо карточка без images[].
  const lightboxImages = galleryImages ?? (activeImage ? [activeImage] : []);

  const scrollToImage = (i: number) => {
    setSelectedImage(i);
    // scrollIntoView на конкретному слайді — надійніше за scrollTo() з
    // обчисленим offset (i * clientWidth), який ламався, якщо контейнер
    // ще не мав актуального clientWidth у момент кліку.
    gallerySlideRefs.current[i]?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  };

  const handleGalleryScroll = () => {
    const el = galleryScrollRef.current;
    if (!el || el.clientWidth === 0) return;
    setSelectedImage(Math.round(el.scrollLeft / el.clientWidth));
  };

  // Лайтбокс — тап по фото в галереї відкриває повноекранний перегляд з
  // можливістю гортати (свайпом) усі фото цієї картки.
  const openLightbox = (i: number) => {
    if (lightboxImages.length === 0) return;
    setSelectedImage(i);
    setLightboxOpen(true);
  };

  const closeLightbox = () => setLightboxOpen(false);

  const handleLightboxScroll = () => {
    const el = lightboxScrollRef.current;
    if (!el || el.clientWidth === 0) return;
    setSelectedImage(Math.round(el.scrollLeft / el.clientWidth));
  };

  // При відкритті лайтбоксу — миттєво (без анімації) прокрутити до фото,
  // яке було обране в основній галереї, і заблокувати скрол сторінки.
  useEffect(() => {
    if (!lightboxOpen) return;
    lightboxSlideRefs.current[selectedImage]?.scrollIntoView({
      behavior: "auto",
      inline: "center",
      block: "nearest",
    });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxOpen]);
  const orderName = hasColors
    ? `${product.name} (${variantLabel(product.colors![selectedColor])})`
    : activeSize
      ? `${product.name} (${activeSize.label})`
      : product.name;
  const inStock = product.inStock !== false;
  // Колишні tiktok-лендинги мали власний фірмовий градієнт під фото —
  // залишаємо його тут (тільки як фон галереї), решта структури тепер
  // ідентична звичайній картці товару. Tailwind не вміє статично
  // проаналізувати динамічний arbitrary-value клас із JSON, тому парсимо
  // рядок "from-[#xxx] to-[#yyy]" вручну і застосовуємо як inline style
  // (той самий підхід, що раніше був у LandingProduct.tsx).
  let galleryBgStyle: { background: string } | undefined;
  if (product.landing) {
    const gradientParts = product.landing.gradient
      .replace("from-[", "")
      .replace("] to-[", ",")
      .replace("]", "")
      .split(",");
    galleryBgStyle = {
      background: `linear-gradient(135deg, ${gradientParts[0]} 0%, ${gradientParts[1]} 100%)`,
    };
  }

  // Parse description markdown (simplified)
  const descHtml = product.description
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '</p><p class="mt-2">')
    .replace(/\n/g, "<br>");

  const featureColors = [
    "bg-emerald-50 text-emerald-600",
    "bg-sky-50 text-sky-600",
    "bg-amber-50 text-amber-600",
    "bg-pink-50 text-pink-600",
  ];

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.image ? `https://www.multi-market.com.ua${product.image}` : undefined,
    // Короткий + повний опис: ІІ-пошук (Gemini, ChatGPT, Copilot) цитує саме
    // цей текст, а короткий опис набору («Для квартири на 1-2 кімнати») сам
    // по собі нічого не пояснює (06.12.2026).
    description: [product.shortDesc, product.description]
      .map((t) => String(t ?? "").trim())
      .filter(Boolean)
      .filter((t, i, arr) => arr.indexOf(t) === i)
      .join(". ")
      .replace(/([.!?…])\. /g, "$1 "),
    sku: `MM-${product.id.toUpperCase()}`,
    // No brand: "Multimarket" is the store, not the manufacturer (Google
    // misrepresentation policy). Add a real brand only when known.
    category: product.categoryName,
    // Характеристики з картки – щоб пошук і ІІ-асистенти брали точні факти.
    ...(product.specs && Object.keys(product.specs).length > 0
      ? {
          additionalProperty: Object.entries(product.specs).map(([name, value]) => ({
            "@type": "PropertyValue",
            name,
            value: String(value),
          })),
        }
      : {}),
    offers: {
      "@type": "Offer",
      url: `https://www.multi-market.com.ua/product/${product.slug}`,
      priceCurrency: "UAH",
      price: effectivePrice,
      ...(effectiveOldPrice && isPromoActive()
        ? { priceValidUntil: PROMO.endsAtDate }
        : {}),
      availability:
        product.inStock === false
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
    },
    // aggregateRating only from real customer reviews shown on the page
    // (rating/reviewCount are computed from product.reviews in lib/products).
    ...(product.reviewCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating,
            reviewCount: product.reviewCount,
          },
        }
      : {}),
  };

  // FAQPage з розділу "Часті запитання" (той самий текст, що видно на сторінці).
  const faqItems = (product.details ?? [])
    .filter((d) => /Часті запитання/i.test(d.title))
    .flatMap((d) =>
      d.body
        .split(/\n\s*\n/)
        .map((block) => {
          const m = block.trim().match(/^\*\*(.+?)\*\*\s*\n([\s\S]+)$/);
          if (!m) return null;
          const answer = m[2]
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .replace(/\*\*/g, "")
            .trim();
          return { q: m[1].trim(), a: answer };
        })
        .filter((x): x is { q: string; a: string } => !!x)
    );
  const faqJsonLd =
    faqItems.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }
      : null;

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
        name: product.categoryName,
        item: `https://www.multi-market.com.ua/category/${product.category}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `https://www.multi-market.com.ua/product/${product.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {isBundle(product) && (
        // Склад набору для пошуку й ІІ-асистентів: що саме входить і скільки (06.12.2026)
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ItemList",
              name: `Склад набору: ${product.name}`,
              numberOfItems: getBundleComponents(product).length,
              itemListElement: getBundleComponents(product).map((c, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: c.qty > 1 ? `${c.label} × ${c.qty}` : c.label,
                url: `https://www.multi-market.com.ua/product/${c.product.slug}`,
              })),
            }),
          }}
        />
      )}
      {faqJsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      {/* Sub-header with breadcrumb */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
        <Link href={`/category/${product.category}`} className="text-lg">
          ←
        </Link>
        <span className="text-xs text-gray-400">{product.categoryName}</span>
        <div className="w-5" />
      </div>

      {/* Gallery area */}
      <div className="relative">
        {galleryImages ? (
          <div
            ref={galleryScrollRef}
            onScroll={handleGalleryScroll}
            className="aspect-square flex overflow-x-auto snap-x snap-mandatory scrollbar-hide"
          >
            {galleryImages.map((img, i) => (
              <div
                key={i}
                ref={(el) => {
                  gallerySlideRefs.current[i] = el;
                }}
                onClick={() => openLightbox(i)}
                className="relative w-full h-full flex-shrink-0 snap-center cursor-zoom-in"
              >
                <Image
                  src={img}
                  alt={`${product.name} – фото ${i + 1}`}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 640px) 100vw, 480px"
                  className={`object-cover ${!inStock ? "grayscale opacity-60" : ""}`}
                />
              </div>
            ))}
          </div>
        ) : (
          <div
            onClick={() => activeImage && openLightbox(0)}
            className={`aspect-square flex items-center justify-center relative overflow-hidden ${
              activeImage ? "cursor-zoom-in" : ""
            } ${galleryBgStyle ? "" : "bg-gradient-to-br from-gray-800 to-gray-900"}`}
            style={galleryBgStyle}
          >
            {activeImage ? (
              <Image
                src={activeImage}
                alt={product.name}
                fill
                priority
                sizes="(max-width: 640px) 100vw, 480px"
                className={`object-cover ${!inStock ? "grayscale opacity-60" : ""}`}
              />
            ) : (
              <span className="text-6xl">{product.emoji}</span>
            )}
          </div>
        )}

        {discount > 0 && (
          <span className="absolute top-3 left-3 bg-red-500 text-white text-[10px] px-2 py-0.5 rounded font-bold">
            -{discount}%
          </span>
        )}

        {!inStock && (
          <span className="absolute top-3 right-3 bg-gray-900/85 text-white text-[10px] px-2.5 py-1 rounded-full font-bold">
            Немає в наявності
          </span>
        )}

        {/* Крапки-індикатори поверх галереї (тільки коли більше 1 фото) */}
        {galleryImages && galleryImages.length > 1 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
            {galleryImages.map((_, i) => (
              <span
                key={i}
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  i === selectedImage ? "bg-white" : "bg-white/40"
                }`}
              />
            ))}
          </div>
        )}

        {/* Мініатюри під галереєю */}
        {galleryImages && galleryImages.length > 1 ? (
          <div className="flex gap-1.5 px-4 py-2 overflow-x-auto scrollbar-hide">
            {galleryImages.map((img, i) => (
              <button
                key={i}
                onClick={() => scrollToImage(i)}
                aria-label={`Фото ${i + 1}`}
                className={`relative w-14 h-14 rounded-md flex-shrink-0 overflow-hidden border-2 ${
                  i === selectedImage ? "border-emerald-500" : "border-transparent"
                }`}
              >
                <Image src={img} alt="" fill sizes="56px" className="object-cover" />
              </button>
            ))}
          </div>
        ) : (
          !product.image && (
            <div className="flex gap-1.5 px-4 py-2 overflow-x-auto scrollbar-hide">
              {[product.emoji, product.emoji, product.emoji, "📦"].map((e, i) => (
                <div
                  key={i}
                  className={`w-14 h-14 rounded-md flex-shrink-0 flex items-center justify-center text-lg ${
                    i === 0
                      ? "border-2 border-emerald-500 bg-gray-100"
                      : "border-2 border-transparent bg-gray-100"
                  }`}
                >
                  {e}
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Color swatches (+ вибір кольору дроту для гірлянд, з 10.11.2026) */}
      {hasColors && (() => {
        const colors = product.colors!;
        const current = colors[selectedColor];
        const wires = Array.from(
          new Map(colors.filter((c) => c.wire).map((c) => [c.wire!, c.wireHex ?? "#9ca3af"])).entries()
        );
        const pick = (i: number) => {
          // НЕ скидаємо selectedImage — лишаємось на тому самому слайді
          // галереї; клемп, якщо в нового варіанта менше фото.
          setSelectedColor(i);
          const c = colors[i];
          const imgs = c.images && c.images.length > 0 ? c.images : [c.image];
          if (selectedImage >= imgs.length) setSelectedImage(0);
        };
        const visible = colors
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => !current.wire || c.wire === current.wire);
        return (
          <>
            {wires.length > 1 && (
              <div className="flex items-center gap-2.5 px-4 mt-3">
                <span className="text-gray-400 text-xs font-semibold">Колір дроту:</span>
                {wires.map(([wire, hex]) => (
                  <button
                    key={wire}
                    onClick={() => {
                      // той самий колір світіння на іншому дроті, якщо є
                      const same = colors.findIndex((c) => c.wire === wire && c.name === current.name);
                      pick(same >= 0 ? same : colors.findIndex((c) => c.wire === wire));
                    }}
                    aria-label={`Дріт: ${wire}`}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      wire === current.wire ? "border-gray-900 scale-110" : "border-gray-200"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <span className="text-gray-700 text-xs font-semibold ml-0.5">{current.wire}</span>
              </div>
            )}
            <div className="flex items-center gap-2.5 px-4 mt-3">
              <span className="text-gray-400 text-xs font-semibold">{wires.length > 1 ? "Колір світіння:" : "Колір:"}</span>
              {visible.map(({ c, i }) => (
                <button
                  key={`${c.wire ?? ""}-${c.name}`}
                  onClick={() => pick(i)}
                  aria-label={c.name}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    i === selectedColor ? "border-gray-900 scale-110" : "border-gray-200"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              <span className="text-gray-700 text-xs font-semibold ml-0.5">{current.name}</span>
            </div>
          </>
        );
      })()}

      {/* Title & Price */}
      <div className="px-4 mt-1">
        <h1 className="text-[17px] font-extrabold leading-tight">
          {product.name}
        </h1>
        <div className="text-[11px] text-gray-400 mt-1">
          Арт. MM-{product.id.toUpperCase()}
          {product.reviewCount > 0 && (
            <> · ⭐ {product.rating} ({product.reviewCount} відгуків)</>
          )}
        </div>
        <div className="flex items-center gap-2.5 mt-2">
          <span
            className={`text-2xl font-black ${
              effectiveOldPrice ? "text-red-500" : ""
            }`}
          >
            {effectivePrice}₴
          </span>
          {effectiveOldPrice && (
            <>
              <span className="text-sm text-gray-400">
                {isSet && "Окремо: "}
                <span className="line-through">{effectiveOldPrice}₴</span>
              </span>
              <span className="bg-amber-50 text-amber-600 text-[10px] px-2 py-0.5 rounded font-bold">
                Економія {savings}₴
              </span>
              {isPromoActive() && (
                <span className="text-[10px] text-gray-500 font-semibold">
                  акція до {PROMO.endsAtLabel}
                </span>
              )}
            </>
          )}
        </div>
        <div className="text-[10px] text-gray-400 mt-1">
          {cardCodDeposit !== null
            ? `${fullPayNow} ₴ при повній оплаті онлайн · або оплата при отриманні з передоплатою ${cardCodDeposit}₴`
            : `${fullPayNow} ₴ при повній оплаті онлайн`}
        </div>
      </div>

      {/* Size selector — товари з розмірними варіантами (різна ціна/собівартість
          на розмір, напр. довжина шланга чи розмір гамака). Горизонтальний
          скрол кнопок-піллів працює однаково добре і для 3, і для 10 варіантів. */}
      {hasSizes && (
        <div className="px-4 mt-3">
          <span className="text-gray-400 text-xs font-semibold">Розмір:</span>
          <div className="flex gap-1.5 mt-1.5 overflow-x-auto pb-1 scrollbar-hide">
            {product.sizes!.map((s, i) => (
              <button
                key={s.slug}
                onClick={() => setSelectedSizeIndex(i)}
                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  i === selectedSizeIndex
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-gray-200 text-gray-600"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 05.12.2026: знижка за кількість — вибір 1/2/3 шт з ціною ступені */}
      {tiers && (
        <div className="px-4 mt-3">
          <span className="text-gray-400 text-xs font-semibold">Кількість:</span>
          <div className="grid grid-cols-3 gap-1.5 mt-1.5">
            {tiers.prices.map((tp, i) => (
              <button
                key={i}
                onClick={() => setTierQty(i + 1)}
                className={`rounded-lg border-2 px-2 py-2 text-center transition-colors ${
                  tierQty === i + 1 ? "border-emerald-500 bg-emerald-50" : "border-gray-200"
                }`}
              >
                <div className="text-xs font-bold">{i + 1} шт</div>
                <div className="text-sm font-black">{tp}₴</div>
              </button>
            ))}
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-1.5">
            {tiers.prices.length} шт – {Math.floor(tiers.prices[tiers.prices.length - 1] / tiers.prices.length)} ₴ за лампу
          </div>
        </div>
      )}

      {/* 05.12.2026: склад готового набору */}
      {isSet && setComponents.length > 0 && (
        <div className="mx-4 mt-3 rounded-xl border border-gray-100 bg-gray-50 p-3">
          <div className="text-xs font-extrabold">Що в наборі</div>
          <div className="mt-2 flex flex-col gap-2">
            {setComponents.map(({ product: c, qty }) => (
              <Link key={c.id} href={`/product/${c.slug}`} className="flex items-center gap-2.5">
                <div className="relative w-11 h-11 flex-shrink-0 rounded-lg overflow-hidden bg-white border border-gray-100">
                  {c.image && <Image src={c.image} alt={c.name} fill sizes="44px" className="object-cover" />}
                </div>
                <div className="flex-1 min-w-0 text-[12px] leading-snug">
                  <span className="font-bold">{qty} шт</span> · {c.name}
                </div>
                <div className="text-[11px] text-gray-400 flex-shrink-0">{c.price * qty}₴</div>
              </Link>
            ))}
          </div>
          <div className="mt-2.5 pt-2 border-t border-gray-200 flex justify-between text-[12px]">
            <span className="text-gray-500">Окремо: <span className="line-through">{setSeparate}₴</span></span>
            <span className="font-bold text-emerald-700">Економія {setSeparate - effectivePrice}₴</span>
          </div>
          <div className="text-[10px] text-gray-400 mt-1">Усі товари набору приходять однією посилкою.</div>
        </div>
      )}

      {/* 05.12.2026: компонент готового набору — посилання на набір */}
      {setsWithThis.length > 0 && (
        <div className="mx-4 mt-3 flex flex-col gap-1">
          {setsWithThis.map((b) => (
            <Link key={b.id} href={`/product/${b.slug}`} className="text-[12px] font-semibold text-emerald-700 underline-offset-2 hover:underline">
              Входить у {bundleShortName(b).replace(/^Набір/, "набір")} – економія {bundleSeparateTotal(b) - b.price} ₴ →
            </Link>
          ))}
        </div>
      )}

      {/* Free shipping progress */}
      <div className="mx-4 mt-3 bg-emerald-50 rounded-lg p-2.5 border border-emerald-200">
        {remaining > 0 ? (
          <>
            <div className="flex justify-between text-[10px] text-gray-600">
              <span>📦 До безкоштовної доставки</span>
              <span className="font-bold text-emerald-600">ще {remaining}₴</span>
            </div>
            <div className="bg-gray-200 rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-emerald-500 to-emerald-600 h-full rounded-full"
                style={{
                  width: `${Math.min(100, (lineNow / FREE_SHIPPING) * 100)}%`,
                }}
              />
            </div>
            <div className="text-[9px] text-gray-400 mt-1">
              {lineNow}₴ з {FREE_SHIPPING}₴ · Додай ще 1 товар!
            </div>
          </>
        ) : (
          <div className="text-center">
            <span className="text-xs font-semibold text-emerald-600">
              ✅ Безкоштовна доставка!
            </span>
          </div>
        )}
      </div>

      {/* Quick features */}
      <div className="flex gap-1.5 px-4 mt-3 flex-wrap">
        {product.features.slice(0, 4).map((f, i) => (
          <span
            key={i}
            className={`text-[9px] px-2 py-1 rounded-full font-semibold ${
              featureColors[i % featureColors.length]
            }`}
          >
            ✓ {f}
          </span>
        ))}
      </div>

      {/* PAS Description */}
      <div className="px-4 mt-4">
        <h3 className="text-[13px] font-extrabold">Опис</h3>
        <div
          className="text-xs leading-relaxed mt-1.5 text-gray-700 [&_strong]:font-bold [&_p]:mt-2"
          dangerouslySetInnerHTML={{ __html: `<p>${descHtml}</p>` }}
        />
      </div>

      {/* Як користуватися — тільки факти з опису постачальника, завжди видимо (не в акордеоні) */}
      {product.usageTips && product.usageTips.length > 0 && (
        <div className="mx-4 mt-4 bg-sky-50 border border-sky-200 rounded-xl p-3.5">
          <h3 className="text-[12px] font-bold text-sky-900">🔧 Як користуватися</h3>
          <ul className="mt-1.5 space-y-1">
            {product.usageTips.map((tip, i) => (
              <li key={i} className="text-[11px] text-sky-900/80 leading-relaxed flex gap-1.5">
                <span className="text-sky-500">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Техніка безпеки — тільки факти з опису постачальника, завжди видимо */}
      {product.safetyNotes && product.safetyNotes.length > 0 && (
        <div className="mx-4 mt-2.5 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
          <h3 className="text-[12px] font-bold text-amber-900">⚠️ Техніка безпеки</h3>
          <ul className="mt-1.5 space-y-1">
            {product.safetyNotes.map((note, i) => (
              <li key={i} className="text-[11px] text-amber-900/80 leading-relaxed flex gap-1.5">
                <span className="text-amber-500">•</span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Розгорнуті розділи + Характеристики + Відгуки. Нативні <details>:
          згорнуті за замовчуванням, але текст завжди в HTML (індексує Google). */}
      <div className="mx-4 mt-4 space-y-2">
        {product.details?.map((d, i) => (
          <details key={i} className="group border border-gray-200 rounded-xl overflow-hidden">
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3.5 py-3 flex justify-between items-center">
              <h3 className="text-[12px] font-bold">{d.title}</h3>
              <span className="text-sm text-gray-400 group-open:rotate-180 transition-transform">▾</span>
            </summary>
            <div
              className="px-3.5 pb-3 text-[11px] text-gray-700 leading-relaxed [&_strong]:font-bold [&_p]:mt-1.5 [&_ul]:mt-1.5 [&_li]:mt-1 [&_a]:text-emerald-600 [&_a]:font-semibold"
              dangerouslySetInnerHTML={{ __html: renderDetailBody(d.body) }}
            />
          </details>
        ))}

        <details className="group border border-gray-200 rounded-xl overflow-hidden">
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3.5 py-3 flex justify-between items-center">
            <span className="text-[12px] font-bold">📋 Характеристики</span>
            <span className="text-sm text-gray-400 group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="px-3.5 pb-3 text-[11px] text-gray-600 space-y-1.5">
            {Object.entries(product.specs).map(([key, val]) => (
              <div key={key} className="flex justify-between gap-3">
                <span className="text-gray-400">{key}</span>
                <span className="font-semibold text-gray-700 text-right">{val}</span>
              </div>
            ))}
          </div>
        </details>

        <details className="group border border-gray-200 rounded-xl overflow-hidden">
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3.5 py-3 flex justify-between items-center">
            <span className="text-[12px] font-bold">
              💬 Відгуки ({product.reviews?.length ?? 0})
            </span>
            <span className="text-sm text-gray-400 group-open:rotate-180 transition-transform">▾</span>
          </summary>
          {product.reviews && product.reviews.length > 0 ? (
            <div className="px-3.5 pb-3 space-y-2">
              {product.reviews.map((r, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center text-white text-[11px] font-bold">
                        {r.name.charAt(0)}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold">{r.name}</div>
                        <div className="text-[8px] text-gray-400">
                          {r.city} · {r.daysAgo === 0 ? "сьогодні" : `${r.daysAgo} дні тому`}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-amber-500">
                      {"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-700 mt-1.5 leading-relaxed">
                    {r.text}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-3.5 pb-3">
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-center">
                <div className="text-[11px] text-gray-500">
                  Поки без відгуків – будьте першим, хто розповість про цей товар!
                </div>
              </div>
            </div>
          )}
        </details>
      </div>

      {/* Bundle / Upsell */}
      {bundleItems.length > 0 && (() => {
        const bundleTotal = effectivePrice + bundleItems.reduce((s, p) => s + p.price, 0);
        return (
          <div className="mx-4 mt-5 border-2 border-emerald-200 rounded-2xl overflow-hidden">
            <div className="bg-emerald-500 px-4 py-2.5 flex items-center gap-2">
              <span className="text-white text-xs font-bold">🛒 Часто купують разом</span>
              <span className="ml-auto text-white/80 text-[10px]">Одна доставка – менша ціна</span>
            </div>
            <div className="px-4 py-3 space-y-2.5 bg-emerald-50/50">
              {/* Current product */}
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 relative rounded-lg bg-white border border-emerald-100 flex items-center justify-center text-xl overflow-hidden flex-shrink-0">
                  {activeImage ? (
                    <Image src={activeImage} alt={product.name} fill sizes="44px" className="object-cover" />
                  ) : (
                    product.emoji
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-semibold text-gray-700 truncate">{orderName}</div>
                  <div className="text-[10px] text-gray-400">Обраний товар</div>
                </div>
                <span className="text-sm font-black text-gray-800">{effectivePrice}₴</span>
              </div>
              {bundleItems.map((bp) => (
                <div key={bp.id} className="flex items-center gap-3 border-t border-emerald-100 pt-2.5">
                  <Link
                    href={bp.externalLanding || `/product/${bp.slug}`}
                    className="flex items-center gap-3 flex-1 min-w-0"
                  >
                    <div className="w-11 h-11 relative rounded-lg bg-white border border-emerald-100 flex items-center justify-center text-xl overflow-hidden flex-shrink-0">
                      {bp.image ? (
                        <Image src={bp.image} alt={bp.name} fill sizes="44px" className="object-cover" />
                      ) : (
                        bp.emoji
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-semibold text-gray-700 truncate">{bp.name}</div>
                      {bp.oldPrice && (
                        <div className="text-[9px] text-gray-400 line-through">{bp.oldPrice}₴</div>
                      )}
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-sm font-black text-emerald-600">{bp.price}₴</span>
                    <button
                      onClick={() => addItem({ id: bp.id, name: bp.name, price: bp.price, emoji: bp.emoji, image: bp.image, slug: bp.slug, category: bp.category, categoryName: bp.categoryName })}
                      className="w-6 h-6 bg-emerald-500 text-white rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
              <button
                onClick={() => {
                  if (!inStock) return;
                  addItem({ id: cartItemId, productId: product.id, name: orderName, price: effectivePrice, emoji: product.emoji, image: product.image, slug: product.slug, category: product.category, categoryName: product.categoryName });
                  bundleItems.forEach((bp) => addItem({ id: bp.id, productId: bp.id, name: bp.name, price: bp.price, emoji: bp.emoji, image: bp.image, slug: bp.slug, category: bp.category, categoryName: bp.categoryName }));
                  setIsCartOpen(true);
                }}
                disabled={!inStock}
                className={`w-full mt-1 py-3 rounded-xl text-xs font-extrabold tracking-wide ${
                  inStock
                    ? "bg-emerald-500 text-white"
                    : "bg-gray-200 text-gray-400 cursor-not-allowed"
                }`}
              >
                {inStock ? `🎁 Взяти все разом – ${bundleTotal}₴` : "Немає в наявності"}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Cross-sell */}
      {crossSell.length > 0 && (
        <div className="px-4 mt-5">
          <h3 className="text-[13px] font-extrabold">🛍 З цим купують</h3>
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

      {/* Related */}
      {related.length > 0 && (
        <div className="px-4 mt-5">
          <h3 className="text-[13px] font-extrabold">👀 Схожі товари</h3>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {related.slice(0, 2).map((p) => (
              <ProductCard
                key={p.id}
                id={p.id}
                slug={p.slug}
                name={p.name}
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
            ))}
          </div>
        </div>
      )}

      <div className="mt-5">
        <Footer />
      </div>

      {/* Sticky Bottom CTA */}
      <div className="fixed bottom-16 left-1/2 -translate-x-1/2 w-full max-w-[480px] sm:max-w-[560px] md:max-w-[680px] lg:max-w-[820px] bg-white border-t border-gray-200 px-4 py-2.5 flex items-center gap-3 z-40">
        <div className="flex-shrink-0">
          {lineOld && (
            <div className="text-[9px] text-gray-400 line-through">
              {lineOld}₴
            </div>
          )}
          <div
            className={`text-lg font-black ${
              lineOld ? "text-red-500" : ""
            }`}
          >
            {lineNow}₴
          </div>
        </div>
        <button
          onClick={() => {
            if (!inStock) return;
            addItem({
              id: cartItemId,
              productId: product.id,
              name: orderName,
              price: effectivePrice,
              emoji: product.emoji,
              image: product.image,
              slug: product.slug,
              category: product.category,
              categoryName: product.categoryName,
            }, buyQty);
            setIsCartOpen(true);
          }}
          disabled={!inStock}
          className={`flex-1 py-3.5 rounded-xl text-sm font-extrabold transition-colors ${
            inStock
              ? "bg-emerald-500 hover:bg-emerald-600 text-white"
              : "bg-gray-200 text-gray-400 cursor-not-allowed"
          }`}
        >
          {inStock ? "Замовити" : "Немає в наявності"}
        </button>
        <button className="w-10 h-10 border-2 border-gray-200 rounded-lg flex items-center justify-center text-lg flex-shrink-0">
          ♡
        </button>
      </div>

      {/* Лайтбокс — повноекранний перегляд фото з гортанням (свайпом) */}
      {lightboxOpen && lightboxImages.length > 0 && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex flex-col"
          onClick={closeLightbox}
        >
          <button
            onClick={closeLightbox}
            aria-label="Закрити"
            className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center text-xl"
          >
            ✕
          </button>

          {lightboxImages.length > 1 && (
            <div className="absolute top-4 left-4 z-10 text-white/90 text-xs font-semibold bg-black/40 px-2.5 py-1 rounded-full">
              {selectedImage + 1} / {lightboxImages.length}
            </div>
          )}

          <div
            ref={lightboxScrollRef}
            onScroll={handleLightboxScroll}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 flex overflow-x-auto snap-x snap-mandatory scrollbar-hide"
          >
            {lightboxImages.map((img, i) => (
              <div
                key={i}
                ref={(el) => {
                  lightboxSlideRefs.current[i] = el;
                }}
                className="relative w-full h-full flex-shrink-0 snap-center flex items-center justify-center"
              >
                {/* Картинку обмежуємо тією ж шириною, що й весь сайт
                    (max-w-820 в layout.tsx), а не на весь viewport: лайтбокс
                    — position: fixed, тому раніше розтягував вихідні фото
                    (часто 1024×1024 чи менше) на весь широкий монітор без
                    обмежень — звідси й "розмито на компʼютері", хоч на
                    телефоні (вузький viewport) та сама картинка виглядала
                    нормально. */}
                <div className="relative w-full h-full max-w-[820px] mx-auto">
                  <Image
                    src={img}
                    alt={`${product.name} – фото ${i + 1}`}
                    fill
                    sizes="(max-width: 820px) 100vw, 820px"
                    className="object-contain"
                  />
                </div>
              </div>
            ))}
          </div>

          {lightboxImages.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex justify-center gap-1.5 pt-2 pb-6"
            >
              {lightboxImages.map((_, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setSelectedImage(i);
                    lightboxSlideRefs.current[i]?.scrollIntoView({
                      behavior: "smooth",
                      inline: "center",
                      block: "nearest",
                    });
                  }}
                  aria-label={`Фото ${i + 1}`}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    i === selectedImage ? "bg-white" : "bg-white/40"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
