import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const SAM_ENDPOINT = "https://api.sam.gov/opportunities/v2/search";

const server = new McpServer({
  name: "sam-gov-mcp",
  version: "1.0.0",
});

// Deterministic demo records used automatically when SAM_API_KEY is not set
// (or when SAM_MOCK=true). Ideal for instant testing and client demos.
const MOCK_OPPORTUNITIES = [
  {
    noticeId: "demo-001",
    title: "Cloud Migration & Cybersecurity Assessment Support",
    solicitationNumber: "70RTAC27Q00001",
    fullParentPathName: "DEPT OF HOMELAND SECURITY.CYBERSECURITY AND INFRASTRUCTURE SECURITY AGENCY",
    postedDate: "2026-12-22",
    type: "Solicitation",
    ptype: "o",
    naicsCode: "541512",
    typeOfSetAside: "SBA",
    state: "VA",
    responseDeadLine: "2027-01-10T17:00:00-05:00",
    uiLink: "https://sam.gov/opp/demo-001/view",
  },
  {
    noticeId: "demo-002",
    title: "Custom Web Portal Modernization (React / Node)",
    solicitationNumber: "47QTCA27R0012",
    fullParentPathName: "GENERAL SERVICES ADMINISTRATION.FEDERAL ACQUISITION SERVICE",
    postedDate: "2026-12-24",
    type: "Combined Synopsis/Solicitation",
    ptype: "k",
    naicsCode: "541511",
    typeOfSetAside: "SBA",
    state: "DC",
    responseDeadLine: "2027-01-04T15:00:00-05:00",
    uiLink: "https://sam.gov/opp/demo-002/view",
  },
  {
    noticeId: "demo-003",
    title: "HVAC Preventative Maintenance & Repair Services",
    solicitationNumber: "36C24427Q0099",
    fullParentPathName: "VETERANS AFFAIRS, DEPARTMENT OF.VHA",
    postedDate: "2026-12-20",
    type: "Sources Sought",
    ptype: "r",
    naicsCode: "238220",
    typeOfSetAside: "SDVOSBC",
    state: "PA",
    responseDeadLine: "2027-01-02T12:00:00-05:00",
    uiLink: "https://sam.gov/opp/demo-003/view",
  },
];

// SAM.gov requires MM/dd/yyyy date strings
function formatSamDate(date) {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function getDateWindow(daysBack) {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - Math.min(Math.max(daysBack, 1), 365));
  return {
    postedFrom: formatSamDate(from),
    postedTo: formatSamDate(to),
  };
}

function normalizeOpportunity(item) {
  const noticeId = item.noticeId || "";
  return {
    noticeId,
    title: item.title || "Untitled",
    solicitationNumber: item.solicitationNumber || null,
    agency: item.fullParentPathName || item.department || null,
    postedDate: item.postedDate || null,
    type: item.type || null,
    naicsCode: item.naicsCode || null,
    setAside: item.typeOfSetAside || null,
    responseDeadLine: item.responseDeadLine || null,
    url: item.uiLink || (noticeId ? `https://sam.gov/opp/${noticeId}/view` : null),
  };
}

async function querySamGov({
  daysBack = 14,
  keyword,
  naicsCode,
  noticeType,
  state,
  setAside,
  limit = 15,
}) {
  const useMock = process.env.SAM_MOCK === "true" || !process.env.SAM_API_KEY;
  if (useMock) {
    const filtered = MOCK_OPPORTUNITIES.filter((item) => {
      if (keyword && !item.title.toLowerCase().includes(keyword.toLowerCase())) return false;
      if (naicsCode && item.naicsCode !== naicsCode) return false;
      if (noticeType && item.ptype !== noticeType) return false;
      if (state && item.state.toUpperCase() !== state.toUpperCase()) return false;
      if (setAside && item.typeOfSetAside.toUpperCase() !== setAside.toUpperCase()) return false;
      return true;
    }).slice(0, limit);

    return {
      source: "mock_demo_data (set SAM_API_KEY for live SAM.gov results)",
      totalRecords: filtered.length,
      opportunities: filtered.map(normalizeOpportunity),
    };
  }

  const { postedFrom, postedTo } = getDateWindow(daysBack);
  const params = new URLSearchParams({
    api_key: process.env.SAM_API_KEY,
    postedFrom,
    postedTo,
    limit: String(Math.min(Math.max(limit, 1), 100)),
    offset: "0",
  });

  if (keyword) params.set("title", keyword);
  if (naicsCode) params.set("ncode", naicsCode);
  if (noticeType) params.set("ptype", noticeType);
  if (state) params.set("state", state.toUpperCase());
  if (setAside) params.set("typeOfSetAside", setAside);

  // Never log or return the request URL because it contains api_key
  const res = await fetch(`${SAM_ENDPOINT}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`SAM.gov API returned HTTP ${res.status}. Check SAM_API_KEY and rate limits.`);
  }

  const data = await res.json();
  const rows = Array.isArray(data.opportunitiesData) ? data.opportunitiesData : [];
  return {
    source: "live_sam_gov_api_v2",
    dateRange: { postedFrom, postedTo },
    totalRecords: Number(data.totalRecords || rows.length),
    opportunities: rows.map(normalizeOpportunity),
  };
}

// Tool 1: Search open RFPs / contract notices
server.tool(
  "search_open_rfps",
  "Search US federal contract opportunities on SAM.gov by keyword, 6-digit NAICS code, notice type (o=solicitation, k=combined, p=presolicitation, r=sources sought, a=award), state, or set-aside.",
  {
    keyword: z.string().optional().describe("Keyword in opportunity title"),
    naicsCode: z.string().optional().describe("6-digit NAICS code, e.g. 541511 for custom software"),
    noticeType: z.enum(["o", "k", "p", "r", "a"]).optional().describe("SAM.gov ptype code"),
    state: z.string().length(2).optional().describe("2-letter US state code, e.g. VA, TX, CA"),
    setAside: z.string().optional().describe("Set-aside code, e.g. SBA for small business"),
    daysBack: z.number().min(1).max(365).default(14).describe("Lookback window in days (max 365)"),
    limit: z.number().min(1).max(100).default(15).describe("Max records to return"),
  },
  async (args) => {
    const result = await querySamGov(args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// Tool 2: Opportunities expiring soon
server.tool(
  "list_expiring_soon",
  "List active federal contract notices whose response deadline falls within the next N days.",
  {
    withinDays: z.number().min(1).max(60).default(7).describe("Deadline window in days from today"),
    naicsCode: z.string().optional().describe("Optional 6-digit NAICS filter"),
    setAside: z.string().optional().describe("Optional set-aside code, e.g. SBA"),
  },
  async ({ withinDays, naicsCode, setAside }) => {
    const result = await querySamGov({ daysBack: 30, naicsCode, setAside, limit: 50 });
    const now = Date.now();
    const cutoff = now + withinDays * 24 * 60 * 60 * 1000;

    const expiring = result.opportunities
      .filter((opp) => {
        if (!opp.responseDeadLine) return false;
        const ts = Date.parse(opp.responseDeadLine);
        return !Number.isNaN(ts) && ts >= now && ts <= cutoff;
      })
      .sort((a, b) => Date.parse(a.responseDeadLine) - Date.parse(b.responseDeadLine));

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              source: result.source,
              withinDays,
              count: expiring.length,
              opportunities: expiring,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// Tool 3: Quick Bid/Skip snapshot based on company profile
server.tool(
  "score_opportunity_fit",
  "Quick rule-based Bid / Review / Skip check comparing one SAM.gov notice against your company's NAICS codes and target set-asides.",
  {
    title: z.string().describe("Opportunity title"),
    naicsCode: z.string().optional().describe("Notice NAICS code"),
    setAside: z.string().optional().describe("Notice set-aside code"),
    responseDeadLine: z.string().optional().describe("Notice response deadline (ISO date)"),
    companyNaicsCodes: z.array(z.string()).default([]).describe("Your company NAICS codes"),
    eligibleSetAsides: z.array(z.string()).default(["SBA"]).describe("Set-asides you qualify for"),
    minDaysToBid: z.number().min(1).default(5).describe("Minimum days needed to prepare a bid"),
  },
  async ({
    title,
    naicsCode,
    setAside,
    responseDeadLine,
    companyNaicsCodes,
    eligibleSetAsides,
    minDaysToBid,
  }) => {
    const met = [];
    const gaps = [];

    if (!companyNaicsCodes.length) {
      gaps.push("No company NAICS codes provided to verify match.");
    } else if (naicsCode && companyNaicsCodes.includes(naicsCode)) {
      met.push(`NAICS ${naicsCode} matches your capabilities.`);
    } else {
      gaps.push(`NAICS ${naicsCode || "missing"} does not match your listed codes.`);
    }

    if (!setAside) {
      met.push("No restrictive set-aside listed (open competition).");
    } else if (
      eligibleSetAsides.map((s) => s.toUpperCase()).includes(setAside.toUpperCase())
    ) {
      met.push(`Set-aside ${setAside} matches your eligibility.`);
    } else {
      gaps.push(`Restricted set-aside (${setAside}) not in your eligible list.`);
    }

    let daysLeft = null;
    if (responseDeadLine) {
      const ts = Date.parse(responseDeadLine);
      if (!Number.isNaN(ts)) {
        daysLeft = Math.ceil((ts - Date.now()) / (24 * 60 * 60 * 1000));
        if (daysLeft >= minDaysToBid) {
          met.push(`${daysLeft} days left to respond (meets ${minDaysToBid}-day minimum).`);
        } else if (daysLeft < 0) {
          gaps.push("Deadline has already passed.");
        } else {
          gaps.push(`Only ${daysLeft} days left (below ${minDaysToBid}-day minimum).`);
        }
      }
    }

    const verdict =
      gaps.some((g) => g.includes("Restricted set-aside") || g.includes("already passed"))
        ? "SKIP"
        : gaps.length === 0
          ? "BID"
          : "REVIEW";

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ title, verdict, daysLeft, met, gaps }, null, 2),
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);