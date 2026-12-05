import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// ДОДАНО 07.11.2026: постійні переадресації (301/308) зі сторінок видалених
// товарів. Файл src/data/redirects.json поповнює адмінка командного центру
// при видаленні картки ({ source: "/product/<slug>", destination:
// "/category/<cat>" }) — щоб старі посилання з Google, реклами й соцмереж не
// вели на 404. Читаємо через fs, щоб будь-яка помилка у файлі не валила білд.
function loadRedirects(): { source: string; destination: string; permanent: boolean }[] {
  try {
    const raw = JSON.parse(readFileSync(join(process.cwd(), "src", "data", "redirects.json"), "utf8"));
    if (!Array.isArray(raw)) return [];
    // Якщо товар повернули в каталог під старим slug — редирект вимикається
    // автоматично, щоб картка знову відкривалась.
    let live = new Set<string>();
    try {
      const products = JSON.parse(readFileSync(join(process.cwd(), "src", "data", "products.json"), "utf8"));
      if (Array.isArray(products)) live = new Set(products.map((p: { slug?: string }) => `/product/${p?.slug}`));
    } catch {}
    return raw
      .filter(
        (r) =>
          r &&
          typeof r.source === "string" &&
          r.source.startsWith("/") &&
          typeof r.destination === "string" &&
          r.destination.startsWith("/") &&
          r.source !== r.destination &&
          !live.has(r.source)
      )
      .map((r) => ({ source: r.source, destination: r.destination, permanent: r.permanent !== false }));
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
    // 05.12.2026: час білду — «знімок сервера» для сезонного оформлення головної
    // (src/lib/season.ts), однаковий у серверному й браузерному бандлі.
    env: { NEXT_PUBLIC_BUILD_TS: String(Date.now()) },
    images: {
      // 20.11.2026: ліміт Vercel Image Optimization (безкоштовний план) вичерпано —
      // /_next/image віддає 402, нові фото не показуються. Роздаємо фото напряму:
      // вони й так уже стиснені в JPEG при імпорті з командного центру.
      unoptimized: true,
          // Локальні фото товарів у /public/products оптимізуються нативно.
      // Частина фото (AI-генеровані) роздаються з CloudFront — дозволяємо
      // цей хост, інакше next/image кине помилку "hostname not configured".
      remotePatterns: [
        {
                  protocol: "https",
                  hostname: "d8j0ntlcm91z4.cloudfront.net",
        },
            ],
    },
    // Старі static HTML лендинги (blender, ventilyator) лишені у /public/landing/
    // для сумісності зі старими посиланнями, але /product/<slug> для цих товарів
    // більше НЕ підміняється на raw HTML — рендериться звичайним App Router
    // роутом /product/[slug] (LandingProduct для blender, стандартний шаблон
    // для ventilyator), щоб мати спільну шапку/нав/кошик як і решта карток сайту.
    // 05.12.2026: лендинг вентилятора прибрано (h03, h10, h12 приховані, замовлення
    // з нього не проходило) — 301 на категорію «Дім». Папку img/ лишаємо: її фото
    // використовує прихована картка h03.
    redirects: async () => [
      { source: "/landing/ventilyator", destination: "/category/home", permanent: true },
      { source: "/landing/ventilyator/index.html", destination: "/category/home", permanent: true },
      ...loadRedirects(),
    ],
    rewrites: async () => ({
          beforeFiles: [
            { source: "/landing/blender", destination: "/landing/blender/index.html" },
                ],
    }),
    headers: async () => [
      {
              source: "/:path*",
              headers: [
                        // Prevent clickjacking — site cannot be embedded in iframes
                { key: "X-Frame-Options", value: "DENY" },
                        // Prevent MIME type sniffing
                { key: "X-Content-Type-Options", value: "nosniff" },
                        // XSS protection
                { key: "X-XSS-Protection", value: "1; mode=block" },
                        // Referrer policy — don't leak full URL to external sites
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                        // Permissions policy — disable unnecessary browser APIs
                {
                            key: "Permissions-Policy",
                            value: "camera=(), microphone=(), geolocation=(), payment=()",
                },
                        // Force HTTPS (Vercel handles this, but belt & suspenders)
                {
                            key: "Strict-Transport-Security",
                            value: "max-age=63072000; includeSubDomains; preload",
                },
                        // Content Security Policy
                {
                            key: "Content-Security-Policy",
                            value: [
                                          "default-src 'self'",
                                          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net https://www.googletagmanager.com",
                                          "style-src 'self' 'unsafe-inline'",
                                          "img-src 'self' data: blob: https:",
                                          "font-src 'self'",
                                          "connect-src 'self' https://api.telegram.org https://connect.facebook.net https://www.facebook.com https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com",
                                          // Meta Pixel (fbevents.js) інколи використовує прихований iframe/form
                                          // як резервний спосіб доставки події, якщо fetch/sendBeacon недоступні.
                                          // Без явного frame-src CSP підставляє default-src 'self' і глушить це
                                          // мовчки (подія просто губиться, без помилки в мережевій вкладці).
                                          "frame-src 'self' https://www.facebook.com",
                                          "frame-ancestors 'none'",
                                          "base-uri 'self'",
                                          // WayForPay і Monobank отримують сабмит форми/редирект на свій
                                          // домен для оплати — без явного дозволу тут CSP тихо блокує
                                          // form.submit() на чужий origin, без помилки в консолі.
                                          "form-action 'self' https://www.facebook.com https://secure.wayforpay.com https://pay.monobank.ua",
                                        ].join("; "),
                },
                      ],
      },
      {
              // Block access to API from external origins
            source: "/api/:path*",
              headers: [
                { key: "X-Robots-Tag", value: "noindex, nofollow" },
                        // Cache prevention for API responses
                {
                            key: "Cache-Control",
                            value: "no-store, no-cache, must-revalidate",
                },
                      ],
      },
      {
              // Product/category photos у /public/products — content-hashed by
            // тому, що ми ніколи не перезаписуємо файл під тим самим ім'ям (нова
            // фотка = новий файл), тому їх безпечно кешувати надовго на клієнті/CDN.
            // Закриває PageSpeed-знахідку аудиту 16.09.2026 ("efficient cache
            // lifetimes", ~173 КіБ потенційної економії).
            source: "/products/:path*",
              headers: [
                {
                            key: "Cache-Control",
                            value: "public, max-age=31536000, immutable",
                },
                      ],
      },
        ],
};

export default nextConfig;
