import { redirectBack, text } from "@/lib/http";
import { setFactStatus } from "@/lib/store";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const status = text((await request.formData()).get("status"));
  if (status === "accepted" || status === "proposed") setFactStatus(id, status);
  return redirectBack(request, "/facts");
}
