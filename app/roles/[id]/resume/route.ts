import fs from "node:fs";
import { getRole } from "@/lib/store";
import { resumeFileIfSafe } from "@/lib/pipeline";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const role = getRole((await context.params).id);
  const file = role ? resumeFileIfSafe(role.pdfPath) : null;
  if (!file) return new Response("Resume not found", { status: 404 });
  const bytes = fs.readFileSync(file);
  return new Response(bytes, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="Akash_Ramesh_Resume.pdf"',
    },
  });
}
