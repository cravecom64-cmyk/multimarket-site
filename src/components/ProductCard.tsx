"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "./CartProvider";

interface ProductCardProps {
  id: string;
  slug: string;
  name: string;
  price: number;
  oldPrice?: number | null;
  emoji: string;
  image?: string;
  rating: number;
  reviewCount: number;
  orderCount: number;
  badges: string[];
  rank?: number;
  externalLanding?: string;
  inStock?: boolean;
  category?: string;
  categoryName?: string;
}

// Летить зменшена копія фото товару до іконки кошика в нижньому меню.
// false — анімацію не показано (немає фото/цілі або prefers-reduced-motion).
function flyToCart(img: HTMLImageElement | null | undefined): boolean {
  if (!img || typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  const target = document.querySelector("[data-cart-target]");
  if (!target) return false;
  const from = img.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const clone = img.cloneNode(true) as HTMLImageElement;
  clone.removeAttribute("srcset");
  Object.assign(clone.style, {
    position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`,
    height: `${from.height}px`, objectFit: "cover", borderRadius: "12px", zIndex: "80",
    pointerEvents: "none", boxShadow: "0 10px 30px rgba(0,0,0,.25)",
  });
  document.body.appendChild(clone);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const anim = clone.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(0.5)`, opacity: 0.95, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.3 },
    ],
    { duration: 520, easing: "cubic-bezier(.5,0,.75,.6)" }
  );
  anim.onfinish = () => clone.remove();
  return true;
}

export function ProductCard({
  id,
  slug,
  name,
  price,
  oldPrice,
  emoji,
  image,
  rating,
  reviewCount,
  orderCount,
  badges,
  rank,
  externalLanding,
  inStock = true,
  category,
  categoryName,
}: ProductCardProps) {
  const { addItem, setIsCartOpen } = useCart();


  const discount = oldPrice
    ? Math.round(((oldPrice - price) / oldPrice) * 100)
    : 0;

  const href = externalLanding || `/product/${slug}`;

  return (
    <div className="product-card bg-gray-50 rounded-xl overflow-hidden border border-gray-100">
      <Link href={href}>
        <div className="aspect-square bg-gray-200 relative flex items-center justify-center text-3xl overflow-hidden">
          {image ? (
            <Image
              src={image}
              alt={name}
              fill
              sizes="(max-width: 640px) 45vw, 160px"
              className={`object-cover ${!inStock ? "grayscale opacity-60" : ""}`}
            />
          ) : (
            emoji
          )}

          {!inStock && (
            <span className="absolute inset-x-0 bottom-0 bg-gray-800/85 text-white text-[8px] text-center py-1 font-semibold">
              Немає в наявності
            </span>
          )}

          {/* Sale badge */}
          {discount > 0 && (
            <span className="absolute top-1.5 right-1.5 bg-red-500 text-white text-[8px] px-1.5 py-0.5 rounded font-bold badge-pulse">
              -{discount}%
            </span>
          )}
        </div>
      </Link>

      <div className="p-2 px-2.5">
        <Link href={href}>
          <div className="text-[10px] font-semibold leading-tight line-clamp-2 min-h-[26px]">
            {name}
          </div>
        </Link>
        {reviewCount > 0 && (
          <div className="text-[8px] text-gray-400 mt-1">
            ⭐ {rating} ({reviewCount})
          </div>
        )}
        <div className="mt-1 flex items-baseline gap-1.5">
          {oldPrice && (
            <span className="text-[9px] text-gray-400 line-through">
              {oldPrice}₴
            </span>
          )}
          <span
            className={`text-sm font-extrabold ${
              oldPrice ? "text-red-500" : ""
            }`}
          >
            {price}₴
          </span>
        </div>
        <button
          onClick={(e) => {
            if (!inStock) return;
            addItem({ id, name, price, emoji, image, slug, category, categoryName });
            // 05.12.2026: коротка анімація «товар летить у кошик», потім кошик.
            const imgEl = (e.currentTarget.closest(".product-card") as HTMLElement | null)?.querySelector("img");
            if (flyToCart(imgEl)) window.setTimeout(() => setIsCartOpen(true), 520);
            else setIsCartOpen(true);
          }}
          disabled={!inStock}
          className={`mt-1.5 w-full text-white text-[10px] font-semibold py-1.5 rounded-md transition-colors ${
            inStock
              ? "bg-emerald-500 hover:bg-emerald-600"
              : "bg-gray-300 cursor-not-allowed"
          }`}
        >
          {inStock ? "Замовити" : "Немає в наявності"}
        </button>
      </div>
    </div>
  );
}
