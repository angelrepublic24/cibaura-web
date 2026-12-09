import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
function load(file, modules = {}, tail = "") {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(code+tail,{exports,require:name=>name in modules?modules[name]:require(name),Intl,Date,Map,Set,console});
  return exports;
}
const ranges = load("src/modules/agency/helpers/earnings-range.ts");
assert.equal(JSON.stringify(ranges.earningsRange("week","2026-11-28","","")),JSON.stringify({from:"2026-11-23",to:"2026-11-30",group:"day"}));
assert.equal(JSON.stringify(ranges.earningsRange("year","2024-02-29","","")),JSON.stringify({from:"2024-01-01",to:"2025-01-01",group:"month"}));
assert.equal(ranges.earningsRange("day","2026-02-30","", ""),null);
assert.equal(ranges.earningsRange("custom","2026-11-28","2026-11-28","2026-11-20"),null);
assert.equal(ranges.earningsRange("custom","2026-11-28","2024-01-01","2026-11-20"),null);
const money=load("src/shared/utils/money.ts");
const {EarningsChart}=load("src/modules/agency/components/earnings-history-explorer.tsx",{
  "next/link":{default:()=>null},"@tanstack/react-query":{useQuery:()=>({})},
  "@/modules/agency/services/earnings-activity.service":{},
  "@/modules/agency/helpers/earnings-range":ranges,"@/shared/utils/money":money,
  "@/shared/components/ui/button":{},"@/shared/components/ui/input":{},"@/shared/components/ui/label":{},"@/shared/components/states":{},
  "@/lib/utils":{cn:(...values)=>values.filter(Boolean).join(" ")},
},"\nexports.EarningsChart=EarningsChart;");
const items=Array.from({length:20},(_,index)=>({key:`booking-${index}`,bookingId:`booking-${index}`,occurredAt:"2026-11-20T12:00:00Z",earnedCents:index===0?-500:1000+index*100,bookingTotalCents:2000+index*100,state:"settled",carLabel:`Test vehicle ${index}`,bookingCount:1}));
const html=renderToStaticMarkup(React.createElement(EarningsChart,{items,currency:"USD",metric:"earnings",group:"booking",onDrill:()=>{}}));
assert.equal((html.match(/href="\/agency\/requests\/booking-/g)||[]).length,20);
assert.ok(html.includes('Test vehicle 19: $29.00. 1 booking'));
assert.ok(html.includes('fill-destructive'));
assert.ok(html.includes('width="1170"'));
assert.ok(!html.includes('progressbar'));
const prices=renderToStaticMarkup(React.createElement(EarningsChart,{items,currency:"USD",metric:"price",group:"booking",onDrill:()=>{}}));
assert.ok(prices.includes('Test vehicle 19: $39.00. 1 booking'));
console.log("Earnings history: actual chart renders twenty booking links, signed earnings, booking values and no progress bars; calendar and leap-year ranges passed.");
