"use client";

// ДОДАНО 05.12.2026: сезонне оформлення головної за датою (Київ), без ручних правок.
// Новорічний банер, огоньки й сніг — до 01.01.2027 00:00 за Києвом.
//
// Чому useSyncExternalStore: сторінка пререндериться під час білду, а дивляться її
// пізніше. Під час гідрації беремо «знімок сервера» — час білду (NEXT_PUBLIC_BUILD_TS,
// однаковий у серверному й браузерному бандлі, тож гідрація без розбіжностей), а одразу
// після неї — справжній поточний час браузера. Перевірка повторюється щохвилини.

import { useSyncExternalStore } from "react";
import { formatCountdown } from "@/lib/promo";

export const NEW_YEAR_SALE_END_ISO = "2026-12-31T23:59:59+02:00";
export const NEW_YEAR_DECOR_OFF_ISO = "2027-01-01T00:00:00+02:00";

const BUILD_TS = Number(process.env.NEXT_PUBLIC_BUILD_TS) || 0;

function subscribe(cb: () => void) {
  const id = window.setInterval(cb, 60_000);
  return () => window.clearInterval(id);
}

// Хвилинна точність — щоб getSnapshot повертав стабільне значення між викликами.
const nowMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const buildMinute = () => Math.floor(BUILD_TS / 60_000) * 60_000;

/** Поточний час з точністю до хвилини; під час гідрації — час білду. */
export function useNowMinute(): number {
  return useSyncExternalStore(subscribe, nowMinute, buildMinute);
}

export function useHomeSeason() {
  const now = useNowMinute();
  const at = now ? new Date(now) : new Date(0);
  return {
    newYearActive: now === 0 || now < new Date(NEW_YEAR_DECOR_OFF_ISO).getTime(),
    countdown: now ? formatCountdown(NEW_YEAR_SALE_END_ISO, at) : null,
  };
}
