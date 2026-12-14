import path from "node:path";
import { sanitizeFolder } from "@/lib/text";

const FILE = "Akash_Ramesh_Resume.pdf";

export type PathOwner = {
  path: string;
  roleId: string;
  status: string;
};

const FROZEN = new Set(["signed_off", "submitting", "submitted", "submit_unconfirmed"]);

export function allocateResumePath(input: {
  resumesDir: string;
  company: string;
  title: string;
  roleId: string;
  owners: PathOwner[];
}) {
  const company = sanitizeFolder(input.company);
  const title = sanitizeFolder(input.title);
  const candidates = [
    path.join(input.resumesDir, company, FILE),
    path.join(input.resumesDir, company, title, FILE),
    path.join(input.resumesDir, company, title, `${input.roleId.slice(0, 8)}-${FILE}`),
  ];
  for (const candidate of candidates) {
    const owner = input.owners.find((item) => item.path === candidate && item.roleId !== input.roleId);
    if (!owner) return candidate;
    if (FROZEN.has(owner.status)) continue;
  }
  return candidates[2];
}

export function pathIsFrozen(owners: PathOwner[], filePath: string, roleId: string) {
  return owners.some((owner) => owner.path === filePath && owner.roleId !== roleId && FROZEN.has(owner.status));
}
