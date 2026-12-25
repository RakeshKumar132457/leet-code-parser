export function createPalette(useColor) {
  const wrap = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  return {
    bold: wrap("1"),
    dim: wrap("2"),
    green: wrap("32"),
    yellow: wrap("33"),
    red: wrap("31"),
    cyan: wrap("36"),
  };
}

export function colorDifficulty(diff, palette) {
  switch (String(diff || "").toLowerCase()) {
    case "easy":
      return palette.green(diff);
    case "medium":
      return palette.yellow(diff);
    case "hard":
      return palette.red(diff);
    default:
      return diff || "Unknown";
  }
}

export function renderBar(count, total, width = 20) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const filled = Math.min(width, Math.max(0, Math.round((pct / 100) * width)));
  return { bar: "█".repeat(filled) + "░".repeat(width - filled), pct };
}
