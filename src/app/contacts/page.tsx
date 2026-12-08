import type { Metadata } from "next";
import { Footer } from "@/components/Footer";

// 08.12.2026 (Павел): поки що єдиний контакт – Telegram підтримки.
const TELEGRAM_SUPPORT = "multimarket_support";

export const metadata: Metadata = {
  title: "Контакти",
  description: "Зв'язок з Multimarket: підтримка в Telegram @multimarket_support – питання щодо замовлення, доставки й повернення.",
  alternates: {
    canonical: "https://www.multi-market.com.ua/contacts",
  },
};

export default function ContactsPage() {
  return (
    <>
      <div className="mx-3 mt-3 rounded-2xl bg-gradient-to-br from-gray-800 to-gray-900 px-5 py-6">
        <h1 className="text-[20px] font-extrabold text-white leading-tight">Контакти</h1>
      </div>

      <div className="px-4 py-6 text-[13px] text-gray-700 leading-relaxed space-y-4">
        <p>
          Питання щодо товару, замовлення, доставки чи повернення – пиши нам у Telegram.
        </p>
        <a
          href={`https://t.me/${TELEGRAM_SUPPORT}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-xl bg-gray-50 border border-gray-100 px-4 py-4 hover:bg-gray-100 transition-colors"
        >
          <span>
            <span className="block text-[11px] text-gray-500">Підтримка в Telegram</span>
            <span className="block text-[15px] font-extrabold text-gray-900">@{TELEGRAM_SUPPORT}</span>
          </span>
          <span className="text-[13px] font-bold text-[#229ED9]">Написати →</span>
        </a>
        <p className="text-[12px] text-gray-500">
          Щоб ми швидше допомогли, вкажи номер замовлення.
        </p>
        {/* 08.12.2026 (Павел): дані продавця – як у публічній оферті (/terms) */}
        <div className="border-t border-gray-100 pt-4 text-[12px] text-gray-600 leading-relaxed">
          <div className="font-extrabold text-gray-900 text-[13px] mb-1">Дані продавця</div>
          Продавець: ФОП Лата Тетяна Олександрівна
          <br />
          РНОКПП / ЄДРПОУ: 3579903289
          <br />
          Адреса реєстрації: Україна, Запорізька обл., Запорізький р‑н,
          с. Михайлівка, вул. Степова, буд. 21
        </div>
      </div>
      <Footer />
    </>
  );
}
