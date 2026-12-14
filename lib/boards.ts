import { melbourneDateFromIso, stripHtml } from "@/lib/text";
import type { BoardResult, Listing } from "@/lib/listings";

const AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

type SeekJob = {
  id: string | number;
  title?: string;
  companyName?: string;
  teaser?: string;
  bulletPoints?: string[];
  listingDate?: string;
  listingDateDisplay?: string;
  salaryLabel?: string;
  locations?: { label?: string }[];
  workArrangements?: { displayText?: string };
};

export async function searchSeek(titles: string[], where: string, today: string): Promise<BoardResult> {
  const listings: Listing[] = [];
  const seen = new Set<string>();
  try {
    for (const title of titles) {
      const url = new URL("https://au.seek.com/api/jobsearch/v5/search");
      url.searchParams.set("keywords", title);
      url.searchParams.set("where", where);
      url.searchParams.set("daterange", "1");
      url.searchParams.set("page", "1");
      url.searchParams.set("pagesize", "20");
      const response = await fetch(url, { headers: { accept: "application/json", "user-agent": AGENT } });
      if (!response.ok) {
        return { portal: "seek", listings, note: `Seek search returned ${response.status}. The session may be blocked.` };
      }
      const body = (await response.json()) as { data?: SeekJob[] };
      for (const job of body.data ?? []) {
        const id = String(job.id);
        if (seen.has(id)) continue;
        const postedAt = job.listingDate ?? "";
        if (postedAt && melbourneDateFromIso(postedAt) !== today) continue;
        seen.add(id);
        const location = job.locations?.[0]?.label ?? where;
        const bullets = (job.bulletPoints ?? []).map((item) => `• ${item}`).join("\n");
        const description = [job.teaser ?? "", bullets, job.salaryLabel ?? "", job.workArrangements?.displayText ?? ""]
          .filter(Boolean)
          .join("\n\n");
        const postingUrl = `https://au.seek.com/job/${id}`;
        listings.push({
          portal: "seek",
          title: job.title ?? title,
          company: job.companyName ?? "Unknown",
          location,
          description:
            description ||
            "Seek's public search returned this role without a description.",
          raw: job,
          applyUrl: postingUrl,
          postingUrl,
          postedLabel: job.listingDateDisplay ?? postedAt,
          postedAt,
          salaryLabel: job.salaryLabel ?? "",
          workArrangement: job.workArrangements?.displayText ?? "",
          easyApply: false,
        });
      }
    }
    return {
      portal: "seek",
      listings,
      note: `Seek public search returned ${listings.length} roles dated ${today}. Applying still needs a signed-in Seek session.`,
    };
  } catch (error) {
    return { portal: "seek", listings, note: `Seek search failed: ${error instanceof Error ? error.message : "unknown error"}` };
  }
}

export async function searchLinkedIn(titles: string[], where: string): Promise<BoardResult> {
  const listings: Listing[] = [];
  const seen = new Set<string>();
  try {
    for (const title of titles) {
      const url = new URL("https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search");
      url.searchParams.set("keywords", title);
      url.searchParams.set("location", where);
      url.searchParams.set("f_TPR", "r86400");
      url.searchParams.set("start", "0");
      const response = await fetch(url, { headers: { "user-agent": AGENT, "accept-language": "en-AU,en;q=0.9" } });
      const html = await response.text();
      if (!response.ok || /sign in|authwall|login/i.test(html.slice(0, 500)) && !html.includes("base-search-card__title")) {
        return {
          portal: "linkedin",
          listings,
          note: "LinkedIn search is logged out. Public guest results were not available.",
        };
      }
      const cards = [...html.matchAll(/<li>[\s\S]*?<\/li>/g)].map((match) => match[0]);
      const chunks = cards.length > 0 ? cards : [html];
      for (const chunk of chunks) {
        const titleMatch = chunk.match(/base-search-card__title">\s*([^<]+)/);
        const companyMatch = chunk.match(/hidden-nested-link[^>]*>\s*([^<]+)/);
        const href = chunk.match(/href="(https:\/\/[^"]+\/jobs\/view\/[^"]+)"/);
        const urn = chunk.match(/urn:li:jobPosting:(\d+)/);
        if (!titleMatch || !urn) continue;
        if (seen.has(urn[1])) continue;
        seen.add(urn[1]);
        const postingUrl = href ? href[1].replace(/&amp;/g, "&") : `https://www.linkedin.com/jobs/view/${urn[1]}`;
        const detail = await fetchLinkedInJob(urn[1]);
        const easy = /easy apply/i.test(chunk) || /easy apply/i.test(detail);
        listings.push({
          portal: "linkedin",
          title: decode(titleMatch[1]),
          company: decode(companyMatch?.[1] ?? "Unknown"),
          location: where,
          description: detail || decode(titleMatch[1]),
          raw: { urn: urn[1], card: chunk.slice(0, 2000) },
          applyUrl: postingUrl,
          postingUrl,
          postedLabel: "past 24 hours",
          postedAt: "",
          salaryLabel: "",
          workArrangement: "",
          easyApply: easy,
        });
      }
    }
    if (listings.length === 0) {
      return { portal: "linkedin", listings, note: "LinkedIn guest search returned no roles for the past 24 hours." };
    }
    return {
      portal: "linkedin",
      listings,
      note: `LinkedIn guest search returned ${listings.length} roles from the past 24 hours. A signed-in session is still required to submit.`,
    };
  } catch (error) {
    return {
      portal: "linkedin",
      listings,
      note: `LinkedIn search failed: ${error instanceof Error ? error.message : "unknown error"}`,
    };
  }
}

async function fetchLinkedInJob(id: string) {
  const response = await fetch(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`, {
    headers: { "user-agent": AGENT },
  });
  if (!response.ok) return "";
  const html = await response.text();
  const markup = html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/);
  return stripHtml(markup?.[1] ?? "");
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}
