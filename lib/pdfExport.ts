export interface PdfParticipantRow {
  name?: string | null;
  contact_email?: string | null;
  form_responses?: Record<string, unknown> | null;
}

export interface PdfSignupField {
  id: string;
  label?: string;
}

export async function exportParticipantsPdf({
  tournamentName,
  participants,
  maxTeams,
  signupFormConfig = [],
}: {
  tournamentName: string;
  participants: PdfParticipantRow[];
  maxTeams: number;
  signupFormConfig?: PdfSignupField[];
}): Promise<void> {
  if (participants.length === 0) return;

  const { jsPDF } = await import("jspdf");
  const isWide = signupFormConfig.length > 2;
  const doc = new jsPDF({
    orientation: isWide ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const usableWidth = pageWidth - margin * 2;
  let y = 48;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(tournamentName || "Tournament Participants", margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Participants (${participants.length} / ${maxTeams})`, margin, y);
  doc.setTextColor(17, 24, 39);
  y += 22;

  const headers = [
    "#",
    "Team / Player",
    "Contact Email",
    ...signupFormConfig.map((f) => String(f.label || f.id)),
  ];

  const colCount = headers.length;
  const numColWidth = 32;
  const remainingWidth = usableWidth - numColWidth;
  const otherColWidth = remainingWidth / Math.max(1, colCount - 1);
  const colWidths = [numColWidth, ...Array(colCount - 1).fill(otherColWidth)];

  const drawRow = (cells: string[], isHeader: boolean, rowIndex: number) => {
    const lineHeight = 12;
    const wrappedCells = cells.map((cell, idx) =>
      doc.splitTextToSize(cell, Math.max(24, colWidths[idx] - 10)) as string[]
    );
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowHeight = maxLines * lineHeight + 12;

    if (y + rowHeight > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }

    if (isHeader) {
      doc.setFillColor(243, 244, 246);
      doc.rect(margin, y, usableWidth, rowHeight, "F");
    } else if (rowIndex % 2 === 1) {
      doc.setFillColor(249, 250, 251);
      doc.rect(margin, y, usableWidth, rowHeight, "F");
    }

    doc.setDrawColor(209, 213, 219);
    let x = margin;
    doc.setFont("helvetica", isHeader ? "bold" : "normal");
    doc.setFontSize(9);

    for (let i = 0; i < cells.length; i++) {
      doc.rect(x, y, colWidths[i], rowHeight);
      doc.text(wrappedCells[i], x + 5, y + 14);
      x += colWidths[i];
    }

    y += rowHeight;
  };

  drawRow(headers, true, 0);

  participants.forEach((p, idx) => {
    const extraCells = signupFormConfig.map((f) => {
      const raw = p.form_responses?.[f.id];
      if (raw === undefined || raw === null || raw === "") return "—";
      if (typeof raw === "boolean") return raw ? "Yes" : "No";
      return String(raw);
    });

    drawRow(
      [
        String(idx + 1),
        String(p.name || ""),
        String(p.contact_email || "—"),
        ...extraCells,
      ],
      false,
      idx
    );
  });

  const slug =
    (tournamentName || "tournament")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "tournament";
  doc.save(`${slug}-participants.pdf`);
}
