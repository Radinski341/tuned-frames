const STOP_WORDS = new Set(["and", "or", "the", "of", "a", "an"]);

export function slugToTitle(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .split(" ")
    .map((word) => {
      if (!word) return "";
      const lower = word.toLowerCase();
      if (STOP_WORDS.has(lower)) {
        return lower;
      }
      if (/^\d{4}$/.test(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ")
    .replace(/\b(\d{2})-(\d{2})-(\d{4})\b/, (_, d, m, y) => {
      const date = new Date(`${y}-${m}-${d}`);
      return isNaN(date.getTime())
        ? `${d} ${m} ${y}`
        : date.toLocaleDateString("en-US", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
    })
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function fileNameToAlt(fileName: string): string {
  const base = fileName.replace(/\.[^/.]+$/, "");
  return slugToTitle(base);
}
