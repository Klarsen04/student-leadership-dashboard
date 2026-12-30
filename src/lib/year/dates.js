const m =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const pattern = new RegExp(
  "\\b(?:(" +
    m +
    ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?|(20\\d{2})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})[/-](\\d{1,2})(?:[/-](20\\d{2}|\\d{2}))?)\\b",
  "i"
);
const pad = (n) => String(n).padStart(2, "0");
export function findDates(source) {
  const result = [],
    seen = new Set();
  for (let line of source.split(/[\n\r;]+/)) {
    line = line.replace(/\s+/g, " ").trim();
    const match = line.match(pattern);
    if (!match) continue;
    const month = match[1]
      ? "jan feb mar apr may jun jul aug sep oct nov dec"
          .split(" ")
          .indexOf(match[1].toLowerCase().slice(0, 3)) + 1
      : +(match[5] || match[7]);
    const num = +(match[2] || match[6] || match[8]),
      year = +(match[3] || match[4] || match[9] || 2027);
    if (year !== 27 && year !== 2027) continue;
    const dt = new Date(2027, month - 1, num);
    if (month !== dt.getMonth() + 1 || num !== dt.getDate()) continue;
    const date = "2027-" + pad(month) + "-" + pad(num);
    const t = line.match(/\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?\b/i);
    const time = t
      ? pad((+t[1] % 12) + (t[3].toLowerCase() === "p" ? 12 : 0)) + ":" + (t[2] || "00")
      : "";
    const title = line
      .replace(match[0], " ")
      .replace(t?.[0] || "", " ")
      .replace(
        /\b(?:due(?: date)?|by|at|on|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/gi,
        " "
      )
      .replace(/^[\s,.:/|–—-]+|[\s,.:/|–—-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    if (!title || seen.has(title + date)) continue;
    seen.add(title + date);
    result.push({ title, date, time, line: line.slice(0, 320), selected: false });
    if (result.length >= 100) break;
  }
  return result;
}
