const { PDFParse } = require("pdf-parse");
function check(ok, message = "Access denied", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function field(value) {
  check(
    typeof value === "string" && value.trim() && value.length <= 180,
    "Check the required fields",
  );
  return value.trim();
}
function event({ title, stamp, kind }) {
  check(
    typeof stamp === "string" &&
      /^\d{4}-\d\d-\d\d(T([01]\d|2[0-3]):[0-5]\d)?$/.test(stamp),
    "Invalid date or time",
  );
  const day = stamp.slice(0, 10),
    date = new Date(day);
  check(!isNaN(date) && date.toISOString().startsWith(day), "Invalid date");
  return { title: field(title), stamp, kind: field(kind) };
}
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function extract(text) {
  const results = new Map();
  const dates =
    /\b(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})(?:st|nd|rd|th)?[\s./-]+(\d{1,2}|[a-z]{3,9})[, ./-]+(\d{4})|([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[, ]+(\d{4}))\b/gi;
  const pad = (n) => String(n).padStart(2, "0");
  let previous = "";
  for (const line of text.split(/\r?\n/)) {
    for (const m of line.matchAll(dates)) {
      const month = m[2] || m[5] || m[7];
      const num =
        Number(month) || 1 + months.indexOf(month.slice(0, 3).toLowerCase());
      let stamp = [
        m[1] || m[6] || m[9],
        pad(num),
        pad(m[3] || m[4] || m[8]),
      ].join("-");
      const time = line
        .slice(m.index + m[0].length)
        .match(/^[,\s-]*(?:at\s*)?(\d{1,2}):(\d\d)\s*(am|pm)?/i);
      if (time?.[3] && (+time[1] < 1 || +time[1] > 12)) continue;
      if (time)
        stamp +=
          "T" +
          pad(
            time[3]
              ? (Number(time[1]) % 12) + (/^p/i.test(time[3]) ? 12 : 0)
              : time[1],
          ) +
          ":" +
          time[2];
      const title = (
        line
          .replace(m[0] + (time?.[0] || ""), "")
          .trim()
          .replace(/^[: -]+|[: -]+$/g, "") ||
        previous ||
        "Academic event"
      ).slice(0, 150);
      const kind = /exam|midterm/i.test(title)
        ? "Exam"
        : /submission|assignment|due|deadline/i.test(title)
          ? "Assignment"
          : /holiday|christmas|boxing day/i.test(title)
            ? "Holiday"
            : "Review";
      try {
        results.set(stamp + title, event({ title, stamp, kind }));
      } catch {
        continue;
      }
      if (results.size === 100) return [...results.values()];
    }
    if (line.trim()) previous = line.trim();
  }
  return [...results.values()];
}
async function scan(data, enabled = true) {
  const pdf = new PDFParse({ data: new Uint8Array(data) });
  try {
    if (!enabled) {
      await pdf.getInfo();
      return [];
    }
    return extract((await pdf.getText()).text);
  } catch {
    check(
      false,
      "Cannot read this PDF. Check whether it is locked or damaged.",
    );
  } finally {
    await pdf.destroy();
  }
}
module.exports = { scan, event, extract, field, check };
