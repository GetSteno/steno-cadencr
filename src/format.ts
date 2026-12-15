const pad = (n: number) => String(n).padStart(2, "0");

/** `dd/MM HH:mm` in local time, formatted by hand so it does not depend on the locale. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
