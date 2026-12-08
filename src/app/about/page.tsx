import type { Metadata } from "next";
import { Footer } from "@/components/Footer";

// 08.12.2026 (Павел): новий текст «Про нас» – без TikTok, «тестування на котах» тощо.
export const metadata: Metadata = {
  title: "Про нас",
  description:
    "Multimarket – світло для дому: аварійні лампи, павербанки, ліхтарі, гірлянди та новорічний декор від перевірених українських постачальників.",
  alternates: {
    canonical: "https://www.multi-market.com.ua/about",
  },
};

const HOW = [
  "Беремо товари лише в перевірених українських постачальників зі складами в Україні.",
  "Перш ніж додати товар, вивчаємо характеристики та відгуки покупців. Сумнівне не беремо.",
  "Відправляємо Новою Поштою, номер накладної надсилаємо одразу.",
  "Відповідаємо за кожне замовлення самі: обмін і повернення протягом 14 днів.",
];

const TILES = [
  { icon: "✓", text: "Перевірені постачальники в Україні" },
  { icon: "📦", text: "Відправка Новою Поштою" },
  { icon: "↩️", text: "Повернення 14 днів" },
];

export default function AboutPage() {
  return (
    <>
      <div className="mx-3 mt-3 rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 px-5 py-6">
        <h1 className="text-[20px] font-extrabold text-white leading-tight">
          Multimarket – світло для дому
        </h1>
      </div>

      <div className="px-4 py-6 text-[13px] text-gray-700 leading-relaxed space-y-4">
        <p>
          Ми підбираємо речі, які рятують, коли вимикають світло, і ті, що
          створюють свято вдома: аварійні лампи, павербанки, ліхтарі,
          гірлянди та новорічний декор.
        </p>

        <div>
          <h2 className="font-extrabold text-gray-900 text-[14px] mb-2">Як ми працюємо</h2>
          <ul className="space-y-2">
            {HOW.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-gray-400">–</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          {TILES.map((t) => (
            <div key={t.text} className="rounded-xl bg-gray-50 border border-gray-100 px-2 py-3 text-center">
              <div className="text-[18px] leading-none font-bold text-emerald-600">{t.icon}</div>
              <div className="mt-1.5 text-[11px] font-semibold leading-snug text-gray-800">{t.text}</div>
            </div>
          ))}
        </div>
      </div>

      <Footer />
    </>
  );
}
