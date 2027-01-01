const UNITS = ['', '', ' Mio.', ' Mrd.', ' Bio.', ' Brd.', ' Trio.', ' Trd.'];

/** Kurze deutsche Zahlen: 0,4 / 12,5 / 1.234 / 12.345 / 1,23 Mio. */
export function formatNumber(n: number): string {
  if (n < 100 && n % 1 !== 0) return (Math.floor(n * 10) / 10).toLocaleString('de-DE');
  if (n < 1e6) return Math.floor(n).toLocaleString('de-DE');
  const group = Math.floor(Math.log10(n) / 3);
  const unit = UNITS[group];
  if (unit === undefined) return n.toExponential(2).replace('.', ',').replace('e+', ' × 10^');
  return (Math.floor((n / 10 ** (group * 3)) * 100) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 }) + unit;
}

export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} Tage`;
}
