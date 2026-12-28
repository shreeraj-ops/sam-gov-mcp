# sam-gov-mcp

Read-only **Model Context Protocol (MCP)** server for searching US federal contract opportunities on the official **SAM.gov Opportunities Public API v2** (`https://api.sam.gov/opportunities/v2/search`).

Built for small US government contractors, IT agencies, and consultants who want Claude, Cursor, or OpenCode to find bids, check deadlines, and run fast Bid / Review / Skip checks in plain English.

## Tools Included (3)

- `search_open_rfps` - filter by keyword, 6-digit NAICS code (`ncode`), notice type (`o`, `k`, `p`, `r`, `a`), 2-letter US state, set-aside (`SBA`, etc.), and lookback window.
- `list_expiring_soon` - list active notices with response deadlines inside the next `N` days.
- `score_opportunity_fit` - rule-based `BID` / `REVIEW` / `SKIP` eligibility check against your NAICS codes, set-asides, and minimum prep days.

## Zero-Key Demo Mode

Runs immediately with built-in sample notices if `SAM_API_KEY` is not set (or when `SAM_MOCK=true`).

## Quick Start (Windows / Mac / Linux)

Requires **Node.js 18+**. Rename the downloaded files to `package.json`, `index.js`, and `README.md` inside one folder:

```powershell
mkdir C:\Users\pshre\sam-gov-mcp
cd C:\Users\pshre\sam-gov-mcp
npm install
node index.js
```

## Get a Free SAM.gov Public API Key

1. Create a free account at `https://sam.gov`.
2. Open **Account Details** -> request a **Public API Key**.
3. Copy the key immediately (SAM.gov hides it when you leave the page).
4. Set `SAM_API_KEY` as an environment variable - never commit it to GitHub.

## Connect to Claude Desktop / OpenCode / Cursor

```json
{
  "mcpServers": {
    "sam-gov": {
      "command": "node",
      "args": ["C:\\Users\\pshre\\sam-gov-mcp\\index.js"],
      "env": {
        "SAM_API_KEY": "PASTE_YOUR_KEY_HERE"
      }
    }
  }
}
```

## Security Notes

- Strictly read-only (zero write/delete/submit tools).
- Never prints or returns `SAM_API_KEY` or raw request URLs containing credentials.

## Example Prompts

- "Find small business IT solicitations (NAICS 541511) posted in the last 14 days."
- "Which federal bids expire in the next 7 days?"
- "Score this notice for our firm (NAICS 541512, SBA eligible, 5 days minimum)."

## Quick Test Prompt

```
"Find small business IT solicitations (NAICS 541511) posted in the last 14 days and score fit for our firm."
```

## Hosted Version & Custom Setup

Want a hosted HTTPS URL (zero Node.js install) or daily federal bid alerts tailored to your firm's NAICS codes?
Email: pshreeraj8263@gmail.com (Hosted plans start at $29/mo | Custom setup from $200 one-time).
