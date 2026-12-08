import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { IconTruck, IconCard } from "@/components/LineIcons";

// 08.12.2026 (Павел): новий текст «Про нас» – без TikTok, тестування, перевірки товарів,
// накладних і повернення; дві плитки внизу.
export const metadata: Metadata = {
  title: "Про нас",
  description:
    "Multimarket – інтернет-магазин товарів для дому на кожен сезон: аварійні лампи, павербанки, ліхтарі, гірлянди та новорічний декор. Доставка Новою Поштою по всій Україні.",
  alternates: {
    canonical: "https://www.multi-market.com.ua/about",
  },
};

const TILES = [
  // лінійні іконки – як у блоці переваг на головній
  { Icon: IconTruck, text: "Доставка Новою Поштою по всій Україні" },
  { Icon: IconCard, text: "−5% при оплаті онлайн" },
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
          Multimarket – інтернет-магазин товарів для дому на кожен сезон.
          Узимку – усе, що допомагає пережити відключення світла: аварійні
          лампи, павербанки, ліхтарі. Перед святами – гірлянди та
          новорічний декор.
        </p>
        <p>
          Ми зібрали в одному місці речі, які справді знадобляться,
          і описали їх так, щоб було легко обрати.
        </p>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {TILES.map((t) => (
            <div key={t.text} className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-3 text-center">
              <t.Icon className="w-5 h-5 mx-auto text-[#B7832F]" />
              <div className="mt-1.5 text-[11px] font-semibold leading-snug text-gray-800">{t.text}</div>
            </div>
          ))}
        </div>
      </div>

      <Footer />
    </>
  );
}
