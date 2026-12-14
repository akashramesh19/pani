import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Fact } from "@/lib/store";

export async function writeResumePdf(input: {
  filePath: string;
  name: string;
  headline: string;
  phone: string;
  email: string;
  location: string;
  linkedin: string;
  facts: Fact[];
}) {
  fs.mkdirSync(path.dirname(input.filePath), { recursive: true });
  const doc = await PDFDocument.create();
  const pageSize: [number, number] = [595, 842];
  let page = doc.addPage(pageSize);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let y = 800;
  const margin = 48;
  const width = 595 - margin * 2;

  const draw = (text: string, size: number, used = font, color = rgb(0.12, 0.1, 0.08)) => {
    const lines = wrap(text, font, size, width);
    for (const line of lines) {
      if (y < 56) {
        page = doc.addPage(pageSize);
        y = 800;
      }
      page.drawText(line, { x: margin, y, size, font: used, color });
      y -= size + 4;
    }
  };

  draw(input.name, 22, bold);
  y -= 2;
  draw(input.headline, 11, font, rgb(0.35, 0.22, 0.16));
  const contact = [input.location, input.phone, input.email, input.linkedin].filter(Boolean).join("  ·  ");
  if (contact) draw(contact, 9, font, rgb(0.3, 0.28, 0.25));
  y -= 8;

  const selected = input.facts;
  const roles = selected.filter((fact) => fact.kind === "role");
  const bullets = selected.filter((fact) => fact.kind === "bullet");
  const skills = selected.filter((fact) => fact.kind === "skill");
  const education = selected.filter((fact) => fact.kind === "education");
  const projects = selected.filter((fact) => fact.kind === "project");

  if (roles.length > 0) {
    draw("Experience", 13, bold);
    for (const role of roles) {
      const label = [role.title, role.employer].filter(Boolean).join(", ") || role.text;
      const dates = [role.startDate, role.endDate].filter(Boolean).join(" – ");
      draw(dates ? `${label}  (${dates})` : label, 11, bold);
      for (const bullet of bullets.filter((item) => item.parentId === role.id)) {
        draw(`• ${bullet.text}`, 10);
      }
      if (!bullets.some((item) => item.parentId === role.id) && role.text && role.text !== label) {
        draw(role.text, 10);
      }
    }
    y -= 6;
  }
  const loose = bullets.filter((item) => !roles.some((role) => role.id === item.parentId));
  if (loose.length > 0) {
    draw("Selected work", 13, bold);
    for (const bullet of loose) draw(`• ${bullet.text}`, 10);
    y -= 6;
  }
  if (skills.length > 0) {
    draw("Skills", 13, bold);
    draw(skills.map((fact) => fact.text).join(" · "), 10);
    y -= 6;
  }
  if (projects.length > 0) {
    draw("Projects", 13, bold);
    for (const fact of projects) draw(fact.text, 10);
    y -= 6;
  }
  if (education.length > 0) {
    draw("Education", 13, bold);
    for (const fact of education) draw(fact.text, 10);
  }

  const bytes = await doc.save();
  fs.writeFileSync(input.filePath, bytes);
}

function wrap(text: string, font: { widthOfTextAtSize: (text: string, size: number) => number }, size: number, width: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}
