"use client";

// ДОДАНО 05.12.2026 (ТЗ Павла «новий головний екран і новорічне оформлення»):
// два банери замість одного синього градієнта — новорічний (~2/3) і блекаут
// (~1/3) на десктопі, один під одним на мобільному (новорічний першим).
// Текст і кнопки — жива верстка поверх фото. Анимації — тільки CSS
// (огоньки гірлянди, сніг усередині банера, світіння лампи), вимикаються при
// prefers-reduced-motion. З 01.01.2027 00:00 (Київ) новорічний блок, огоньки
// й сніг зникають самі — блекаут стає банером на всю ширину (див. useHomeSeason).

import Image from "next/image";
import Link from "next/link";
import { useHomeSeason } from "@/lib/season";
import { NY_GARLAND_FROM, NY_MAX_DISCOUNT, BK_E27_LAMP_FROM, BK_POWERBANK_MAX } from "@/lib/homeOffer";

// 05.12.2026 (ТЗ п.6): конкретний офер замість слоганів; числа — з каталогу при збірці.
const NBSP = "\u00A0";
const NY_TITLE =
  NY_GARLAND_FROM && NY_MAX_DISCOUNT
    ? `Гірлянди від${NBSP}${NY_GARLAND_FROM}${NBSP}₴ і${NBSP}знижки до${NBSP}${NY_MAX_DISCOUNT}%`
    : NY_GARLAND_FROM
      ? `Гірлянди від ${NY_GARLAND_FROM}${NBSP}₴`
      : "Гірлянди та новорічний декор";
// 05.12.2026: обіцянку «2 товари – мінус 10%» прибрано (знижки немає, рішення Павла).
const BK_TITLE = BK_E27_LAMP_FROM
  ? `Аварійні лампи в${NBSP}патрон E27 від${NBSP}${BK_E27_LAMP_FROM}${NBSP}₴`
  : `Аварійні лампи в${NBSP}патрон E27`;
const BK_SUB = BK_POWERBANK_MAX ? `Павербанки до ${BK_POWERBANK_MAX}${NBSP}мА·год` : "Павербанки";

// Детерміновані «випадкові» значення — однакові на сервері й у браузері,
// щоб не було розбіжностей при гідрації.
// Округлення до 3 знаків — щоб рядки стилів збігались між сервером і браузером.
const r3 = (n: number) => Math.round(n * 1000) / 1000;
function pseudo(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return r3(x - Math.floor(x));
}

const BULBS = Array.from({ length: 22 }, (_, i) => ({
  left: r3(2 + (i * 96) / 21),
  top: r3(6 + Math.sin((i / 21) * Math.PI * 3) * 5 + 5),
  delay: r3(pseudo(i, 1) * 4),
  dur: r3(2.6 + pseudo(i, 2) * 2.4),
}));

const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: r3(pseudo(i, 3) * 100),
  size: r3(2 + pseudo(i, 4) * 3),
  delay: r3(-pseudo(i, 5) * 12),
  dur: r3(8 + pseudo(i, 6) * 8),
  drift: r3((pseudo(i, 7) - 0.5) * 40),
  opacity: r3(0.35 + pseudo(i, 8) * 0.45),
}));

function GarlandLights() {
  return (
    <div className="hero-garland" aria-hidden>
      <svg className="hero-garland-wire" viewBox="0 0 100 20" preserveAspectRatio="none">
        <path
          d={`M0 9 ${BULBS.map((b) => `L${b.left} ${b.top}`).join(" ")} L100 9`}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="0.35"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {BULBS.map((b, i) => (
        <span
          key={i}
          className="hero-bulb"
          style={{ left: `${b.left}%`, top: `${r3(b.top * 1.6)}px`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }}
        />
      ))}
    </div>
  );
}

function Snow() {
  return (
    <div className="hero-snow" aria-hidden>
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="hero-flake"
          style={
            {
              left: `${f.left}%`,
              width: `${f.size}px`,
              height: `${f.size}px`,
              opacity: f.opacity,
              animationDelay: `${f.delay}s`,
              animationDuration: `${f.dur}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function NewYearBanner({ countdown }: { countdown: string | null }) {
  return (
    <section className="hero-card hero-card-ny relative overflow-hidden rounded-2xl">
      <Snow />
      <GarlandLights />
      <div className="relative z-10 grid grid-cols-[1fr_auto] items-center gap-2 px-5 pt-10 pb-6 md:px-7 md:pt-12 md:pb-8">
        <div className="min-w-0">
          <div className="hero-eyebrow"><span className="whitespace-nowrap">Новорічний розпродаж</span> <span className="whitespace-nowrap">до 31 грудня</span></div>
          <h1 className="hero-title hero-title-offer mt-2">{NY_TITLE}</h1>
          <p className="hero-sub mt-2.5">Роса-нитка, штори, вуличні гірлянди та декор
            <br />
            <span className="whitespace-nowrap">Нова Пошта 1–3 дні</span>
          </p>
          <p className="hero-timer mt-3.5" aria-live="polite">
            До кінця акції: <span className="font-bold text-[#F5C46B]">{countdown ?? " "}</span>
          </p>
          <Link href="/category/newyear" className="hero-btn mt-5">
            Обрати гірлянду
          </Link>
        </div>
        <div className="hero-photo-ny relative">
          <div className="hero-glow-warm" aria-hidden />
          <Image
            src="/products/home/hero-garland-a1.webp"
            alt="Гірлянда Роса-нитка 50 м, 500 LED, тепле світло"
            width={604}
            height={776}
            priority
            sizes="(min-width: 768px) 270px, 42vw"
            className="relative w-full h-auto"
          />
        </div>
      </div>
    </section>
  );
}

function BlackoutBanner({ wide }: { wide: boolean }) {
  return (
    <section className={`hero-card hero-card-bk relative overflow-hidden rounded-2xl ${wide ? "" : "md:h-full"}`}>
      <div
        className={`relative z-10 grid items-center gap-2 px-5 py-6 h-full ${
          wide ? "grid-cols-[1fr_auto] md:px-7 md:py-9" : "grid-cols-[1fr_auto] md:grid-cols-1 md:px-5 md:py-6 md:content-between"
        }`}
      >
        <div className={`min-w-0 ${wide ? "" : "md:order-2"}`}>
          <div className="hero-eyebrow">Сезон відключень</div>
          {wide ? (
            <h1 className="hero-title hero-title-offer mt-2">{BK_TITLE}</h1>
          ) : (
            <h2 className="hero-title hero-title-sm mt-2">{BK_TITLE}</h2>
          )}
          <p className="hero-sub mt-2.5">
            {BK_SUB}
            <br />
            <span className="whitespace-nowrap">Нова Пошта 1–3 дні</span>
          </p>
          <Link href="/category/blackout" className="hero-btn hero-btn-ghost mt-5">
            До розділу «Блекаут»
          </Link>
        </div>
        <div className={`hero-photo-bk relative ${wide ? "" : "md:order-1 md:mx-auto"}`}>
          <div className="hero-glow-lamp" aria-hidden />
          <Image
            src="/products/home/hero-lamp-a1.webp"
            alt="Аварійна LED-лампа Intelligent Emergency Bulb 20W з акумуляторами"
            width={292}
            height={620}
            priority={wide}
            sizes="120px"
            className="relative w-full h-auto"
          />
        </div>
      </div>
    </section>
  );
}

export function HomeHero() {
  const { newYearActive, countdown } = useHomeSeason();

  if (!newYearActive) {
    return (
      <div className="mx-3 mt-3">
        <BlackoutBanner wide />
      </div>
    );
  }

  return (
    <div className="mx-3 mt-3 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr]">
      <NewYearBanner countdown={countdown} />
      <BlackoutBanner wide={false} />
    </div>
  );
}
