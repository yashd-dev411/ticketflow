const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const moneyPrecise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(value: number): string {
  return Number.isInteger(value) ? money.format(value) : moneyPrecise.format(value);
}

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const fullDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });

export function parts(dateTime: string) {
  const date = new Date(dateTime);
  return {
    day: new Intl.DateTimeFormat("en-GB", { day: "2-digit" }).format(date),
    month: new Intl.DateTimeFormat("en-GB", { month: "short" }).format(date).toUpperCase(),
    weekday: weekday.format(date),
    date: fullDate.format(date),
    time: time.format(date),
    dayMonth: dayMonth.format(date),
    isoDate: date.toISOString().slice(0, 10),
    timestamp: date.getTime(),
  };
}

export function formatDateTime(dateTime: string): string {
  const p = parts(dateTime);
  return `${p.date} · ${p.time}`;
}

export function isPast(dateTime: string): boolean {
  return new Date(dateTime).getTime() < Date.now();
}

export function relativeDay(dateTime: string): string {
  const target = new Date(dateTime);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const dayStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diff = Math.round((dayStart - start) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  return parts(dateTime).dayMonth;
}

export function toLocalInput(dateTime: string): string {
  const d = new Date(dateTime);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many;
}
