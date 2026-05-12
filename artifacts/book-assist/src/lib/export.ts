export interface ExportItem {
  id: number;
  platform: string;
  contentType: string;
  content: string;
  hashtags?: string | null;
  callToAction?: string | null;
  calendarDate?: string | null;
  scheduledDate?: string | null;
  isApproved: boolean;
  isPublished: boolean;
}

// ── Clipboard ──────────────────────────────────────────────────────────────

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    // Fallback for older browsers / non-secure contexts
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.cssText = "position:absolute;left:-9999px";
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
    return true;
  } catch {
    return false;
  }
}

export function buildItemText(item: ExportItem): string {
  const lines: string[] = [];
  lines.push(`Platform: ${item.platform}`);
  lines.push(`Type: ${item.contentType.replace(/_/g, " ")}`);
  lines.push("");
  lines.push(item.content);
  if (item.hashtags) { lines.push(""); lines.push(item.hashtags); }
  if (item.callToAction) { lines.push(""); lines.push(`CTA: ${item.callToAction}`); }
  if (item.calendarDate) { lines.push(`Scheduled: ${item.calendarDate}`); }
  return lines.join("\n");
}

// ── File download helper ────────────────────────────────────────────────────

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  // iOS Safari: open in new tab (download via blob URL not reliable on iOS)
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIOS) {
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── TXT download ────────────────────────────────────────────────────────────

export function downloadAsTxt(item: ExportItem, bookTitle: string) {
  const content = buildItemText(item);
  const safe = bookTitle.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
  triggerDownload(content, `${safe}_${item.platform}_${item.contentType}.txt`, "text/plain");
}

// ── CSV ────────────────────────────────────────────────────────────────────

function csvCell(val: string | null | undefined): string {
  if (!val) return '""';
  const escaped = val.replace(/"/g, '""').replace(/\r?\n/g, " ");
  return `"${escaped}"`;
}

const CSV_HEADERS = [
  "ID", "Platform", "Content Type", "Content", "Hashtags",
  "Call to Action", "Scheduled Date", "Approved", "Published",
];

function itemToCsvRow(item: ExportItem): string {
  return [
    csvCell(String(item.id)),
    csvCell(item.platform),
    csvCell(item.contentType.replace(/_/g, " ")),
    csvCell(item.content),
    csvCell(item.hashtags),
    csvCell(item.callToAction),
    csvCell(item.calendarDate ?? item.scheduledDate),
    csvCell(item.isApproved ? "Yes" : "No"),
    csvCell(item.isPublished ? "Yes" : "No"),
  ].join(",");
}

export function downloadSingleAsCsv(item: ExportItem, bookTitle: string) {
  const rows = [CSV_HEADERS.join(","), itemToCsvRow(item)];
  const safe = bookTitle.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
  triggerDownload(rows.join("\n"), `${safe}_${item.platform}_content.csv`, "text/csv");
}

export function downloadAllAsCsv(items: ExportItem[], bookTitle: string) {
  const rows = [CSV_HEADERS.join(","), ...items.map(itemToCsvRow)];
  const safe = bookTitle.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
  triggerDownload(rows.join("\n"), `${safe}_all_content.csv`, "text/csv");
}

export function downloadSelectedAsCsv(items: ExportItem[], bookTitle: string) {
  const rows = [CSV_HEADERS.join(","), ...items.map(itemToCsvRow)];
  const safe = bookTitle.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
  triggerDownload(rows.join("\n"), `${safe}_selected_content.csv`, "text/csv");
}

export function downloadAllAsTxt(items: ExportItem[], bookTitle: string) {
  const sections = items.map((item, i) =>
    `=== Item ${i + 1} ===\n${buildItemText(item)}`
  );
  const content = sections.join("\n\n" + "─".repeat(60) + "\n\n");
  const safe = bookTitle.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
  triggerDownload(content, `${safe}_all_content.txt`, "text/plain");
}
