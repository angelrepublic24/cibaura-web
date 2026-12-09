"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, List, Search, ArrowUpRight } from "lucide-react";
import { getEarningsActivity, getEarningsActivityBounds, type EarningsActivityItem } from "@/modules/agency/services/earnings-activity.service";
import { businessDay, earningsRange, shiftDay, type EarningsPeriod } from "@/modules/agency/helpers/earnings-range";
import { formatMoneyCents } from "@/shared/utils/money";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { cn } from "@/lib/utils";

const selectClass="h-10 rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const PERIODS=[{key:"day",label:"Daily"},{key:"week",label:"Weekly"},{key:"month",label:"Monthly"},{key:"year",label:"Annual"},{key:"custom",label:"Custom range"}] as const;
export function EarningsHistoryExplorer() {
  const [period,setPeriod]=useState<EarningsPeriod>("day");
  const [anchor,setAnchor]=useState(businessDay);
  const [customFrom,setCustomFrom]=useState(businessDay);
  const [customTo,setCustomTo]=useState(businessDay);
  const [view,setView]=useState<"chart"|"table">("chart");
  const [search,setSearch]=useState(""); const [draftSearch,setDraftSearch]=useState("");
  const [state,setState]=useState(""); const [sort,setSort]=useState("time");
  const [metric,setMetric]=useState<"earnings"|"price">("earnings");
  const boundsQuery=useQuery({queryKey:["agency","earnings-activity-bounds"],queryFn:getEarningsActivityBounds});
  const bounds=boundsQuery.data;
  useEffect(()=>{
    if(!bounds?.firstDate || !bounds.lastDate)return;
    const first=bounds.firstDate; const last=bounds.lastDate;
    setAnchor(current=>current<first||current>last?first:current);
    setCustomFrom(current=>current<first||current>last?first:current);
    setCustomTo(current=>current<first||current>last?last:current);
  },[bounds]);
  const dateOptions=useMemo(()=>{
    const groups=new Map<string,{value:string;anchor:string;last:string}>();
    for(const day of bounds?.dates??[]) {
      const d=new Date(day+"T00:00:00Z");
      const key=period==="week"?shiftDay(day,-((d.getUTCDay()+6)%7)):period==="month"?day.slice(0,7):period==="year"?day.slice(0,4):day;
      const existing=groups.get(key);if(existing)existing.last=day;else groups.set(key,{value:key,anchor:day,last:day});
    }
    return [...groups.values()];
  },[bounds,period]);
  const selectedDate=period==="week"?shiftDay(anchor,-((new Date(anchor+"T00:00:00Z").getUTCDay()+6)%7)):period==="month"?anchor.slice(0,7):period==="year"?anchor.slice(0,4):anchor;
  const rawRange=earningsRange(period,anchor,customFrom,customTo);
  const range=rawRange&&bounds?.firstDate&&bounds.lastDate?{...rawRange,from:rawRange.from<bounds.firstDate?bounds.firstDate:rawRange.from,to:rawRange.to>shiftDay(bounds.lastDate,1)?shiftDay(bounds.lastDate,1):rawRange.to}:null;
  const validRange=range&&range.from<range.to?range:null;
  const filters={...validRange, search:search||undefined,state:state||undefined};
  const query=useQuery({queryKey:["agency","earnings-activity",filters],enabled:!!validRange,queryFn:()=>{if(!validRange)throw new Error("Choose valid dates.");return getEarningsActivity({...validRange,search:search||undefined,state:state||undefined});}});
  const data=query.data;
  const daily=range?.group==="booking";
  const items=useMemo(()=>{
    if(!data)return [];
    const rows=[...data.items];
    if(sort==="earnings")rows.sort((a,b)=>b.earnedCents-a.earnedCents);
    if(sort==="price"&&data.group==="booking")rows.sort((a,b)=>(b.bookingTotalCents??0)-(a.bookingTotalCents??0));
    return rows;
  },[data,sort]);
  function drill(item:EarningsActivityItem) {
    setAnchor(data?.group==="month"?(bounds?.dates.find(date=>date.startsWith(item.key.slice(0,7)))??item.key):item.key); setPeriod(data?.group==="month"?"month":"day"); setSort("time");
  }
  if(boundsQuery.isPending)return <LoadingState label="Loading available history…" />;
  if(boundsQuery.isError)return <ErrorState title="Could not load history dates" message={boundsQuery.error.message} onRetry={()=>boundsQuery.refetch()} />;
  if(!bounds?.firstDate)return <section className="rounded-2xl border border-border bg-surface p-8"><h2 className="text-lg font-semibold">Earnings history</h2><p className="mt-3 text-sm text-muted-foreground">No earnings have been recorded yet. Your history will start with your first real earnings activity.</p></section>;
  return <section className="overflow-hidden rounded-2xl border border-border bg-surface" aria-labelledby="earnings-history-title">
    <div className="space-y-5 border-b border-border p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 id="earnings-history-title" className="text-lg font-semibold">Earnings history</h2><p className="mt-1 text-sm text-muted-foreground">Explore your income and open the bookings behind each amount.</p></div><div className="flex gap-1 rounded-lg border border-border p-1"><Button size="sm" variant={view==="chart"?"secondary":"ghost"} aria-pressed={view==="chart"} onClick={()=>setView("chart")}><BarChart3 className="h-4 w-4" />Chart</Button><Button size="sm" variant={view==="table"?"secondary":"ghost"} aria-pressed={view==="table"} onClick={()=>setView("table")}><List className="h-4 w-4" />Table</Button></div></div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5"><Label className="block" htmlFor="earnings-period">Period</Label><select id="earnings-period" className={selectClass} value={period} onChange={e=>{setPeriod(e.target.value as EarningsPeriod);setAnchor(bounds.dates.find(date=>date>=anchor)??bounds.lastDate??anchor);setSort("time");}}>{PERIODS.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select></div>
        {period==="custom"?<><div className="space-y-1.5"><Label className="block" htmlFor="earnings-from">From</Label><select id="earnings-from" className={selectClass} value={customFrom} onChange={e=>{setCustomFrom(e.target.value);if(e.target.value>customTo)setCustomTo(e.target.value);}}>{bounds.dates.map(day=><option key={day} value={day}>{day}</option>)}</select></div><div className="space-y-1.5"><Label className="block" htmlFor="earnings-to">Through</Label><select id="earnings-to" className={selectClass} value={customTo} onChange={e=>setCustomTo(e.target.value)}>{bounds.dates.filter(day=>day>=customFrom).map(day=><option key={day} value={day}>{day}</option>)}</select></div></>:<div className="space-y-1.5"><Label className="block" htmlFor="earnings-date">{period==="year"?"Year":period==="month"?"Month":period==="week"?"Week":"Date"}</Label><select id="earnings-date" className={selectClass} value={selectedDate} onChange={e=>setAnchor(dateOptions.find(option=>option.value===e.target.value)?.anchor??bounds.firstDate??anchor)}>{dateOptions.map(option=><option key={option.value} value={option.value}>{period==="week"?`${option.anchor} – ${option.last}`:option.value}</option>)}</select></div>}

        <div className="space-y-1.5"><Label className="block" htmlFor="earnings-state">Booking status</Label><select id="earnings-state" className={selectClass} value={state} onChange={e=>setState(e.target.value)}><option value="">All statuses</option>{["settled","returned","active","accepted","cancelled"].map(value=><option key={value} value={value}>{value.slice(0,1).toUpperCase()+value.slice(1)}</option>)}</select></div>
        <form className="flex min-w-56 flex-1 items-end gap-2" onSubmit={e=>{e.preventDefault();setSearch(draftSearch.trim());}}><div className="flex-1 space-y-1.5"><Label className="block" htmlFor="earnings-search">Search</Label><Input id="earnings-search" placeholder="Booking ID, vehicle or plate" value={draftSearch} maxLength={100} onChange={e=>setDraftSearch(e.target.value)} /></div><Button type="submit" variant="outline" size="icon" aria-label="Search earnings"><Search className="h-4 w-4" /></Button></form>
        <Button variant="ghost" onClick={()=>{setDraftSearch("");setSearch("");setState("");setSort("time");}}>Clear filters</Button>
      </div>
      {validRange?<p className="text-xs text-muted-foreground">{validRange.from} → {shiftDay(validRange.to,-1)} · Santo Domingo time</p>:<p role="alert" className="text-sm text-destructive">Choose valid dates spanning up to one year.</p>}
    </div>
    {validRange && query.isPending?<LoadingState label="Loading earnings history…" />:query.isError?<ErrorState title="Could not load history" message={query.error.message} onRetry={()=>query.refetch()} />:data?<>
      <dl className="grid gap-5 border-b border-border p-5 sm:grid-cols-3 sm:p-6"><div><dt className="text-xs text-muted-foreground">Agency earnings in this period</dt><dd className="mt-2 text-2xl font-semibold tabular-nums text-primary">{formatMoneyCents(data.earnedCents,data.currency)}</dd></div><div><dt className="text-xs text-muted-foreground">Bookings with earnings activity</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{data.bookingCount}</dd></div><div><dt className="text-xs text-muted-foreground">Full value of these bookings</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{formatMoneyCents(data.grossBookingCents,data.currency)}</dd></div></dl>
      <div className="p-5 sm:p-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">{daily?"Bookings in order of earnings activity":data.group==="month"?"Monthly comparison":"Daily comparison"}</p><div className="flex flex-wrap gap-2">{daily?<select aria-label="Chart amount" className={selectClass} value={metric} onChange={e=>setMetric(e.target.value as "earnings"|"price")}><option value="earnings">Agency earnings</option><option value="price">Booking value</option></select>:null}<select aria-label="Sort history" className={selectClass} value={sort} onChange={e=>setSort(e.target.value)}><option value="time">Chronological</option><option value="earnings">Highest earnings first</option>{daily?<option value="price">Highest booking value first</option>:null}</select></div></div>
      {data.bookingCount===0&&data.items.length===0?<p className="py-14 text-center text-sm text-muted-foreground">No earnings match this period and these filters.</p>:view==="chart"?<EarningsChart items={items} currency={data.currency} metric={daily?metric:"earnings"} group={data.group} onDrill={drill} />:<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b border-border text-left text-xs uppercase text-muted-foreground"><th className="pb-3 font-medium">{daily?"Booking / vehicle":"Period"}</th><th className="pb-3 text-right font-medium">{daily?"Booking value":"Bookings"}</th><th className="pb-3 text-right font-medium">Agency earnings</th><th className="pb-3 text-right font-medium">Details</th></tr></thead><tbody className="divide-y divide-border">{items.map(item=><tr key={item.key}><td className="py-4"><p className="font-medium">{daily?item.carLabel:item.key}</p><p className="mt-1 text-xs text-muted-foreground">{daily?`${item.bookingId?.slice(0,8)??"Adjustment"} · ${new Date(item.occurredAt).toLocaleTimeString("en-US",{timeZone:data.timeZone,hour:"numeric",minute:"2-digit"})} · ${item.state??""}`:data.group==="month"?"Month":"Day"}</p></td><td className="py-4 text-right tabular-nums">{daily?(item.bookingTotalCents===null?"—":formatMoneyCents(item.bookingTotalCents,data.currency)):item.bookingCount}</td><td className="py-4 text-right font-semibold tabular-nums">{formatMoneyCents(item.earnedCents,data.currency)}</td><td className="py-4 text-right">{item.bookingId?<Link href={`/agency/requests/${item.bookingId}`} className="inline-flex items-center gap-1 text-primary hover:underline">View booking<ArrowUpRight className="h-3.5 w-3.5" /></Link>:!daily?<Button variant="link" size="sm" onClick={()=>drill(item)}>View {data.group==="month"?"month":"day"}</Button>:"—"}</td></tr>)}</tbody></table></div>}
      {data.truncated?<p className="mt-4 text-sm text-warning">Showing the first 1,000 results. Narrow the filters to see the remaining bookings.</p>:null}
      <p className="mt-5 text-xs leading-5 text-muted-foreground">Earnings follow when credits and adjustments were recorded, not when a booking was requested. Refunds can reduce a period. Bank transfers are excluded. Full booking value is shown for comparison and is not agency profit.</p></div>
    </>:null}
  </section>;
}

function EarningsChart({items,currency,metric,group,onDrill}:{items:EarningsActivityItem[];currency:string;metric:"earnings"|"price";group:"booking"|"day"|"month";onDrill:(item:EarningsActivityItem)=>void}) {
  const container = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(1000);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setViewportWidth(entries[0]?.contentRect.width ?? 1000));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const value=(item:EarningsActivityItem)=>metric==="price"?(item.bookingTotalCents??0):item.earnedCents;
  const max=Math.max(...items.map(value),0); const min=Math.min(...items.map(value),0); const span=max-min||1;
  const plotHeight=220; const baseline=30+plotHeight*(max/span); const chartWidth=Math.max(viewportWidth,760,items.length*54+90); const step=(chartWidth-90)/Math.max(1,items.length);
  return <div ref={container} className="overflow-x-auto"><svg role="group" aria-label={`${metric==="price"?"Booking value":"Agency earnings"} chart. Each column opens its booking or period.`} viewBox={`0 0 ${chartWidth} 300`} width={chartWidth} height={300} className="block h-[300px]" style={{minWidth:"100%"}}>
    {[0,0.5,1].map(fraction=>{const y=30+plotHeight*fraction;return <g key={fraction}><line x1={75} x2={chartWidth-10} y1={y} y2={y} stroke="currentColor" className="text-border" strokeDasharray="3 4" /><text x={65} y={y+4} textAnchor="end" className="fill-muted-foreground text-[10px]">{formatMoneyCents(Math.round(max-span*fraction),currency)}</text></g>})}
    <line x1={75} x2={chartWidth-10} y1={baseline} y2={baseline} stroke="currentColor" className="text-border" />
    {items.map((item,index)=>{const amount=value(item);const height=Math.abs(amount)/span*plotHeight;const barWidth=Math.min(72,Math.max(10,step*0.7));const x=80+index*step+(step-barWidth)/2;const y=amount>=0?baseline-height:baseline;const label=group==="booking"?`#${index+1}`:group==="month"?new Date(item.key+"T00:00:00Z").toLocaleDateString("en-US",{month:"short",timeZone:"UTC"}):item.key.slice(5);const description=`${group==="booking"?item.carLabel:item.key}: ${formatMoneyCents(amount,currency)}. ${item.bookingCount} booking${item.bookingCount===1?"":"s"}`;return <a key={item.key} href={item.bookingId?`/agency/requests/${item.bookingId}`:"#earnings-history-title"} aria-label={description} onClick={e=>{if(!item.bookingId){e.preventDefault();if(group!=="booking")onDrill(item);}}} className="group outline-none"><title>{description}</title><rect x={x} y={amount===0?baseline-3:y} width={barWidth} height={Math.max(3,height)} rx={4} className={cn("transition-opacity group-hover:opacity-70 group-focus:stroke-2 group-focus:stroke-foreground",amount<0?"fill-destructive":"fill-primary")} /><text x={x+barWidth/2} y={278} textAnchor="middle" className="fill-muted-foreground text-[10px]">{label}</text>{items.length<=12?<text x={x+barWidth/2} y={amount>=0?y-9:y+height+14} textAnchor="middle" className="fill-foreground text-[10px]">{formatMoneyCents(amount,currency)}</text>:null}</a>})}
  </svg></div>;
}
