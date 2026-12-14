import { NextResponse } from "next/server";

export async function readForm(request: Request) {
  return request.formData();
}

export function redirectBack(_request: Request, pathname: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { location: pathname },
  });
}

export function text(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}
