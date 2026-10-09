/** Quotes a CSV cell when it contains a comma, quote or line break. */
const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  // A leading = + - @ would run as a formula in Excel; prefix it.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * Rows to a CSV file body. `columns` is [[header, (row) => value], ...].
 * Lines end in CRLF and the byte-order mark makes Excel read non-English
 * names as UTF-8.
 */
const toCsv = (columns, rows) => {
  const lines = [columns.map(([header]) => csvCell(header)).join(",")];
  for (const row of rows) lines.push(columns.map(([, value]) => csvCell(value(row))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
};

/** Paise to a plain rupee number for spreadsheets: 249900 -> "2499.00". */
const rupees = (paise) => (paise === null || paise === undefined ? "" : (paise / 100).toFixed(2));

module.exports = { csvCell, toCsv, rupees };
