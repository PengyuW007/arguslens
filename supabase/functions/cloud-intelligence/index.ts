// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { collector } from "./handler.ts";

// The shared desktop module also declares a Node-only downloader. This worker uses only its parser.
declare global { var Buffer: typeof import("node:buffer").Buffer; }

Deno.serve(collector({
  url: (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, ""),
  key: JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? "",
  token: Deno.env.get("INTELLIGENCE_TOKEN") ?? "",
  translate: Deno.env.get("TRANSLATE_PUBLIC_NEWS") === "true",
}));
