import { redirectBack, text } from "@/lib/http";
import { importCv } from "@/lib/pipeline";

export async function POST(request: Request) {
  importCv(text((await request.formData()).get("cv")));
  return redirectBack(request, "/facts");
}
