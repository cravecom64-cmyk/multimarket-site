import { NextRequest, NextResponse } from "next/server";
import { buildPurchaseFields } from "@/lib/wayforpay";
import { findPriceMismatch, getPaymentSplit, payBasketLines, PRICE_CHANGED_MESSAGE } from "@/lib/checkout";
import { storedPayMode } from "@/lib/orderPayMode";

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
}

interface CheckoutBody {
  orderId: string;
  items: OrderItem[];
  // ВАЖЛИВО: customerPhone більше НЕ вшивається у orderReference — на
  // відміну від Monobank (де reference прихований), WayForPay показує
  // orderReference клієнту прямо в чеку/сповіщенні про оплату як "номер
  // замовлення" (підтверджено реальним чеком 2026-08-14 — там був сирий
  // URL-encoded текст замість номера). Телефон+товар для сповіщення про
  // відмову беремо не звідси, а з першого Telegram-повідомлення, яке вже
  // йде на /api/order одразу при оформленні (містить ім'я/телефон/товари).
  customerPhone?: string;
  payMode?: "full" | "cod"; // 28.11.2026 — запасний варіант, основне джерело — збережене замовлення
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

    // Сума рахується СЕРВЕРНО з items, а не з того, що передав клієнт —
    // і від неї рахуємо депозит/повну оплату (Рішення Павла 12.11.2026).
    // buildPurchaseFields сам підсумовує items у amount, тому для депозиту
    // підміняємо items на один синтетичний рядок "Передоплата" на суму
    // депозиту — інакше WayForPay стягне повну вартість товарів.
    // Ціни — лише з каталогу (28.11.2026), як і в /api/order.
    if (findPriceMismatch(body.items)) {
      return NextResponse.json({ error: PRICE_CHANGED_MESSAGE }, { status: 409 });
    }
    const split = getPaymentSplit(body.items, await storedPayMode(body.orderId, body.payMode));

    const { actionUrl, fields } = buildPurchaseFields({
      // Чистий orderId — WayForPay показує це значення клієнту в чеку як
      // номер замовлення, тому сюди не можна вшивати технічні дані.
      orderReference: body.orderId,
      items: split.isDeposit
        ? [
            {
              name: `Передоплата за замовлення ${body.orderId} (залишок ${split.codRemainder}\u20b4 - при отриманні)`.slice(0, 128),
              price: split.onlineAmount,
              count: 1,
            },
          ]
        : payBasketLines(body.items).map((l) => ({
            name: l.name.slice(0, 128),
            price: l.unitPrice, // повна оплата — ціна зі знижкою 5% (і за кількість)
            count: l.qty,
          })),
      // Повертаємо НЕ напряму на /order/success (сторінку), а на проміжний
      // API-роут — WayForPay POST-ить сюди дані оплати, а звичайна Next.js
      // сторінка не вміє приймати POST ("Server action not found").
      // ?ref= лишається чистим orderId (без телефону) — саме з ним звіряє
      // /order/success localStorage-запис.
      returnUrl: `${SITE_URL}/api/checkout/wayforpay/return?ref=${encodeURIComponent(body.orderId)}`,
      serviceUrl: `${SITE_URL}/api/webhook/wayforpay`,
    });

    return NextResponse.json({ actionUrl, fields });
  } catch (error) {
    console.error("WayForPay checkout error:", error);
    return NextResponse.json({ error: "Payment gateway error" }, { status: 500 });
  }
}
