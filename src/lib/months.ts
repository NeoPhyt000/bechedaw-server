const TIMEZONE = "Asia/Dhaka";

// Changes a date field into a month like "2026-12". Used inside an aggregation.
export function monthOf(field: string) {
  return { $dateToString: { format: "%Y-%m", date: field, timezone: TIMEZONE } };
}

// The last 6 months, the oldest first: ["2026-07", "2026-08", ... "2026-12"]
export function getLastMonths() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE }); // "2026-12-27"
  const [year, month] = today.split("-").map(Number);

  return [5, 4, 3, 2, 1, 0].map((monthsAgo) => {
    return new Date(Date.UTC(year, month - 1 - monthsAgo, 1)).toISOString().slice(0, 7);
  });
}

// The first moment of the oldest of those months, in Bangladesh time.
export function getFirstDate() {
  return new Date(`${getLastMonths()[0]}-01T00:00:00+06:00`);
}
