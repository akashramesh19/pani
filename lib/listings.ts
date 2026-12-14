export type Listing = {
  portal: "seek" | "linkedin";
  title: string;
  company: string;
  location: string;
  description: string;
  raw: unknown;
  applyUrl: string;
  postingUrl: string;
  postedLabel: string;
  postedAt: string;
  salaryLabel: string;
  workArrangement: string;
  easyApply: boolean;
};

export type BoardResult = {
  portal: "seek" | "linkedin";
  listings: Listing[];
  note: string;
};
