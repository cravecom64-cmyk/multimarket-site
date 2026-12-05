"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "./CartProvider";
import { IconHome, IconGrid, IconSearch, IconHeart, IconCart } from "./LineIcons";

// 05.12.2026: лінійні іконки замість емодзі.
const navItems = [
  { href: "/", icon: <IconHome className="w-[22px] h-[22px]" />, label: "Головна" },
  { href: "/category/home", icon: <IconGrid className="w-[22px] h-[22px]" />, label: "Каталог" },
  { href: "/search", icon: <IconSearch className="w-[22px] h-[22px]" />, label: "Пошук" },
  { href: "/", icon: <IconHeart className="w-[22px] h-[22px]" />, label: "Обране" },
  { href: "#cart", icon: <IconCart className="w-[22px] h-[22px]" />, label: "Кошик" },
];

export function BottomNav() {
  const pathname = usePathname();
  const { setIsCartOpen, totalItems } = useCart();

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] sm:max-w-[560px] md:max-w-[680px] lg:max-w-[820px] bg-white border-t border-gray-100 z-40 flex justify-around items-center py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/" && item.label === "Головна"
            : pathname.startsWith(item.href);

        if (item.href === "#cart") {
          return (
            <button
              key={item.label}
              onClick={() => setIsCartOpen(true)}
              data-cart-target
              className="flex flex-col items-center relative"
            >
              <span className="text-gray-500">{item.icon}</span>
              {totalItems > 0 && (
                <span className="absolute -top-1 right-0 bg-red-500 text-white text-[8px] rounded-full w-3.5 h-3.5 flex items-center justify-center font-bold">
                  {totalItems}
                </span>
              )}
              <span className="text-[8px] text-gray-400 mt-0.5">
                {item.label}
              </span>
            </button>
          );
        }

        return (
          <Link
            key={item.label}
            href={item.href}
            className="flex flex-col items-center"
          >
            <span className={isActive ? "text-emerald-500" : "text-gray-500"}>{item.icon}</span>
            <span
              className={`text-[8px] mt-0.5 ${
                isActive
                  ? "text-emerald-500 font-semibold"
                  : "text-gray-400"
              }`}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}