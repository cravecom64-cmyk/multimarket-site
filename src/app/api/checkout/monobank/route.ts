import { NextRequest, NextResponse } from "next/server";
import { createInvoice } from "@/lib/monobank";
import { findPriceMismatch, getPaymentSplit, payBasketLines, PRICE_CHANGED_MESSAGE } from "@/lib/checkout";
import { storedPayMode } from "@/lib/orderPayMode";

// Той самий rate-limit підхід, що й у /api/order — окремий лічильник,
// бо це окремий serverless endpoint (Vercel не ділить in-memory стан між ними).
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW = 60_000;
const RATE_LIMIT_MAX = 3;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW);
  rateLimitMap.set(ip, recent);
  if (recent.length >= RATE_LIMIT_MAX) return true;
  recent.push(now);
  rateLimitMap.set(ip, recent);
  return false;
}

interface OrderItem {
  id?: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
}

interface CheckoutBody {
  orderId: string;
  items: OrderItem[];
  totalPrice: number;
  payMode?: "full" | "cod"; // 28.11.2026 — запасний варіант, основне джерело — збережене замовлення
  // Телефон клієнта — не показується покупцю (Monobank не виводить
  // "reference" на сторінці оплати, на відміну від "destination"), але
  // повертається нам назад у webhook/status — так у сповіщенні про відмову
  // оплати одразу видно кому телефонувати, без пошуку заявки в Telegram.
  customerPhone?: string;
}

const SITE_URL = "https://www.multi-market.com.ua";

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body: CheckoutBody = await req.json();

    if (!body.orderId || typeof body.orderId !== "string") {
      return NextResponse.json({ error: "Invalid orderId" }, { status: 400 });
    }

    if (!body.items || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return NextResponse.json({ error: "Invalid cart" }, { status: 400 });
    }

    for (const item of body.items) {
      if (
        !item.name ||
        typeof item.price !== "number" ||
        item.price <= 0 ||
        typeof item.quantity !== "number" ||
        item.quantity <= 0 ||
        item.quantity > 99
      ) {
        return NextResponse.json({ error: "Invalid cart item" }, { status: 400 });
      }
    }

    // Сума рахується СЕРВЕРНО з items, а не береться з body.totalPrice —
    // клієнт не може підмінити суму оплати.

    // Чистої "наложки" більше не існує (Рішення Павла 12.11.2026): від
    // COD_MIN_TOTAL стягуємо лише депозит (getPaymentSplit), не повну суму
    // товарів — тож і фіскальний чек-кошик для депозиту має бути ОДНИМ
    // рядком "Передоплата" на суму депозиту, а не реальним переліком
    // товарів за повною ціною (інакше сума кошика не зійдеться з amount).
    // Ціни — лише з каталогу (28.11.2026), як і в /api/order.
    if (findPriceMismatch(body.items)) {
      return NextResponse.json({ error: PRICE_CHANGED_MESSAGE }, { status: 409 });
    }
    const split = getPaymentSplit(body.items, await storedPayMode(body.orderId, body.payMode));

    const phoneDigits = (body.customerPhone || "").replace(/\D/g, "");
    // reference не показується клієнту (на відміну від destination) — сюди
    // безпечно додати телефон і назву товару, щоб у webhook-сповіщенні про
    // відмову оплати одразу було видно і кому телефонувати, і що замовляли.
    const itemSummary = body.items
      .map((i) => i.name)
      .slice(0, 2)
      .join(", ")
      .slice(0, 100) + (body.items.length > 2 ? ` +${body.items.length - 2}` : "");
    const reference = `${body.orderId}--p${phoneDigits}--i${encodeURIComponent(itemSummary)}`;

    const basketOrder = split.isDeposit
      ? [
          {
            name: `Передоплата за замовлення ${body.orderId} (залишок ${split.codRemainder}\u20b4 — при отриманні)`.slice(0, 128),
            qty: 1,
            sum: Math.round(split.onlineAmount * 100),
            unit: "шт",
            code: "deposit",
          },
        ]
      : payBasketLines(body.items).map((l, idx) => ({ l, i: body.items[idx], idx })).map(({ l, i, idx }) => ({
          name: l.name.slice(0, 128),
          qty: l.qty,
          // повна оплата — ціна зі знижкою 5% (сума кошика = amount); рядок зі
          // знижкою за кількість — одна позиція на суму рядка (payBasketLines)
          sum: Math.round(l.unitPrice * 100),
          unit: "шт",
          // Код позиції — обов'язковий, бо на акаунті увімкнена фіскалізація.
          // Беремо id товару з каталогу; якщо його немає (не мало б траплятись
          // з нашого фронтенду) — падаємо на порядковий номер, аби не зривати
          // весь чек через одну позицію без id.
          code: i.id || `item-${idx + 1}`,
          // Абсолютний URL — Monobank не приймає відносні шляхи для icon.
          icon: i.image ? `${SITE_URL}${i.image}` : undefined,
        }));

    const invoice = await createInvoice({
      amount: Math.round(split.onlineAmount * 100), // копійки — депозит або повна сума, НЕ завжди calculatedTotal
      reference,
      destination: split.isDeposit
        ? `Передоплата за замовлення ${body.orderId} — Multimarket`
        : `Замовлення ${body.orderId} — Multimarket`,
      basketOrder,
      redirectUrl: `${SITE_URL}/order/success?ref=${encodeURIComponent(body.orderId)}`,
      webHookUrl: `${SITE_URL}/api/webhook/monobank`,
      validitySeconds: 3600,
    });

    return NextResponse.json({
      invoiceId: invoice.invoiceId,
      pageUrl: invoice.pageUrl,
    });
  } catch (error) {
    console.error("Monobank checkout error:", error);
    return NextResponse.json({ error: "Payment gateway error" }, { status: 500 });
  }
}
