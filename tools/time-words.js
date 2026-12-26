// Seconds in the largest unit that fits, in words: 5400 is "1.5 hours".
export function duration(seconds, lang) {
  const [size, unit] = [
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
  ].find(([size]) => seconds >= size) || [1, "second"];
  return new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: 1 }).format(
    seconds / size,
  );
}
