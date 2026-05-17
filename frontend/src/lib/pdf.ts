import jsPDF from "jspdf";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PdfRequest {
  destination: string;
  days: number;
  budget: number;
  currency: string;
  preferences: string;
  plan: string;
}

// ── Internal helpers ──────────────────────────────────────────────────────────

interface DaySection {
  num: number;
  title: string;
  content: string;
}

function parseDays(plan: string): { intro: string; days: DaySection[] } {
  const lines = plan.split("\n");
  const hits: Array<{ lineIdx: number; num: number; title: string }> = [];

  lines.forEach((line, idx) => {
    const stripped = line
      .trim()
      .replace(/^#+\s*/, "")
      .replace(/\*+/g, "")
      .replace(/_/g, "");
    const m = stripped.match(/^Day\s+(\d+)[:\s\-–—]+(.*)/i);
    if (m) hits.push({ lineIdx: idx, num: parseInt(m[1]), title: m[2].trim() });
  });

  if (hits.length === 0) return { intro: plan, days: [] };

  const intro = lines.slice(0, hits[0].lineIdx).join("\n").trim();
  const days = hits.map((h, i) => ({
    num: h.num,
    title: h.title,
    content: lines
      .slice(h.lineIdx + 1, i < hits.length - 1 ? hits[i + 1].lineIdx : undefined)
      .join("\n")
      .trim(),
  }));
  return { intro, days };
}

// Strip markdown formatting to plain text
function md(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
}

// pt → mm (1 pt = 0.3528 mm), with 1.35× line-height factor
const lhMm = (sizePt: number) => sizePt * 0.3528 * 1.35;

// Day badge palette (RGB triples)
const DAY_PALETTE: [number, number, number][] = [
  [59, 130, 246],   // blue-500
  [139, 92, 246],   // violet-500
  [16, 185, 129],   // emerald-500
  [245, 158, 11],   // amber-500
  [244, 63, 94],    // rose-500
  [6, 182, 212],    // cyan-500
  [236, 72, 153],   // pink-500
];

// ── Main export ───────────────────────────────────────────────────────────────

export function downloadItineraryPDF(req: PdfRequest): void {
  const { destination, days, budget, currency, preferences, plan } = req;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const PW = doc.internal.pageSize.getWidth();   // 210 mm
  const PH = doc.internal.pageSize.getHeight();  // 297 mm
  const MX = 18;   // horizontal margin
  const MY = 16;   // vertical margin (body start)
  const TW = PW - 2 * MX; // usable text width
  const FOOTER_Y = PH - 9;

  let y = MY;
  let pageNum = 1;

  // ── Footer stamp ────────────────────────────────────────────────────────────
  const stampFooter = () => {
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(160, 160, 160);
    doc.text(
      `AI Travel Planner  •  Generated ${new Date().toLocaleDateString()}`,
      MX,
      FOOTER_Y,
    );
    doc.text(`${pageNum}`, PW - MX, FOOTER_Y, { align: "right" });
  };

  // ── Page break guard ────────────────────────────────────────────────────────
  const need = (heightMm: number) => {
    if (y + heightMm > FOOTER_Y - 4) {
      stampFooter();
      doc.addPage();
      pageNum += 1;
      y = MY;
    }
  };

  // ── Low-level text writer ────────────────────────────────────────────────────
  const write = (
    text: string,
    sizePt: number,
    style: "normal" | "bold" | "italic",
    rgb: [number, number, number],
    indentMm = 0,
    gapAfterMm = 1.5,
  ) => {
    if (!text.trim()) { y += gapAfterMm; return; }
    doc.setFontSize(sizePt);
    doc.setFont("helvetica", style);
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    const wrapped = doc.splitTextToSize(text, TW - indentMm);
    const blockH = wrapped.length * lhMm(sizePt) + gapAfterMm;
    need(blockH);
    doc.text(wrapped, MX + indentMm, y);
    y += blockH;
  };

  // ── Markdown block renderer ──────────────────────────────────────────────────
  const renderBlock = (block: string) => {
    for (const raw of block.split("\n")) {
      const line = raw.trim();
      if (!line) { y += 2; continue; }

      if (/^#{1,3}\s/.test(line)) {
        // Heading
        write(md(line), 11.5, "bold", [15, 23, 42], 0, 2.5);
      } else if (/^\*\*[^*]/.test(line) && line.endsWith("**")) {
        // Standalone bold line (e.g. **Overview**:)
        write(md(line), 10, "bold", [15, 23, 42], 0, 1.8);
      } else if (/^[-•*]\s/.test(line)) {
        // Bullet point
        const content = md(line.replace(/^[-•*]\s+/, ""));
        // Bullet dot
        doc.setFontSize(9.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 116, 139); // slate-500
        need(lhMm(9.5) + 1.5);
        doc.text("•", MX + 3, y); // •
        // Bullet text (allow inline bold detection)
        const hasBold = /\*\*/.test(line);
        doc.setTextColor(51, 65, 85); // slate-700
        if (hasBold) {
          // Render the bolded prefix (e.g. **Morning**:) then the rest
          const boldMatch = content.match(/^(.*?):\s+(.*)/);
          if (boldMatch) {
            doc.setFont("helvetica", "bold");
            const label = `${boldMatch[1]}: `;
            const labelW = doc.getTextWidth(label);
            doc.text(label, MX + 7, y);
            doc.setFont("helvetica", "normal");
            const rest = doc.splitTextToSize(boldMatch[2], TW - 7 - labelW);
            doc.text(rest, MX + 7 + labelW, y);
            y += lhMm(9.5) * rest.length + 1.5;
          } else {
            write(content, 9.5, "normal", [51, 65, 85], 7, 1.5);
          }
        } else {
          write(content, 9.5, "normal", [51, 65, 85], 7, 1.5);
        }
      } else {
        // Regular paragraph
        write(md(line), 9.5, "normal", [51, 65, 85], 0, 1.5);
      }
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // PAGE 1 — COVER HEADER
  // ─────────────────────────────────────────────────────────────────────────────

  // Blue header band
  doc.setFillColor(30, 64, 175);
  doc.rect(0, 0, PW, 32, "F");

  doc.setFontSize(21);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.text("AI Travel Planner", PW / 2, 13, { align: "center" });

  doc.setFontSize(14);
  doc.setFont("helvetica", "normal");
  doc.text(destination, PW / 2, 24, { align: "center" });

  y = 40;

  // Trip metadata row
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  const meta = [
    `${days} day${days !== 1 ? "s" : ""}`,
    `${budget} ${currency}`,
    ...(preferences ? [preferences] : []),
  ].join("  •  ");
  doc.text(meta, MX, y);
  y += 5;

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(MX, y, PW - MX, y);
  y += 7;

  // ─────────────────────────────────────────────────────────────────────────────
  // CONTENT
  // ─────────────────────────────────────────────────────────────────────────────

  const parsed = parseDays(plan);

  // Intro block
  if (parsed.intro) {
    renderBlock(parsed.intro);
    y += 3;
  }

  // Day sections
  if (parsed.days.length > 0) {
    for (const day of parsed.days) {
      const [r, g, b] = DAY_PALETTE[(day.num - 1) % DAY_PALETTE.length];

      // Ensure the day header + at least 20mm of content fits before forcing a break
      need(28);

      // Colored day header bar
      doc.setFillColor(r, g, b);
      doc.roundedRect(MX, y, TW, 9.5, 2, 2, "F");

      // Badge circle
      doc.setFillColor(255, 255, 255, 0.25);
      doc.circle(MX + 6.5, y + 4.75, 4, "F");

      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(255, 255, 255);
      doc.text(String(day.num), MX + 6.5, y + 6, { align: "center" });

      // Day title
      doc.setFontSize(10.5);
      const titleText = day.title ? `Day ${day.num}  —  ${day.title}` : `Day ${day.num}`;
      doc.text(titleText, MX + 13.5, y + 6.4);

      y += 13;

      // Day content
      renderBlock(day.content);
      y += 5;
    }
  } else if (!parsed.intro) {
    // No day sections and no intro detected — render full plan as plain text
    renderBlock(plan);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // FINAL FOOTER
  // ─────────────────────────────────────────────────────────────────────────────
  stampFooter();

  // Trigger download
  const slug = destination.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  doc.save(`${slug}-itinerary.pdf`);
}
