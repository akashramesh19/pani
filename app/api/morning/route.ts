import { redirectBack } from "@/lib/http";
import { morningRun } from "@/lib/pipeline";

export async function POST(request: Request) {
  await morningRun();
  return redirectBack(request, "/");
}
