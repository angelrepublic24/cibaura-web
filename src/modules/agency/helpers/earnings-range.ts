export type EarningsPeriod = "day" | "week" | "month" | "year" | "custom";
export function isoDay(date: Date) { return date.toISOString().slice(0,10); }
export function shiftDay(day: string, count: number) { const date = new Date(day+"T00:00:00Z"); date.setUTCDate(date.getUTCDate()+count); return isoDay(date); }
export function businessDay() {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santo_Domingo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  return ["year","month","day"].map(key=>parts.find(p=>p.type===key)?.value).join("-");
}
function validDay(value: string) {
  const parsed = new Date(value + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime()) && isoDay(parsed) === value;
}
export function earningsRange(period: EarningsPeriod, anchor: string, customFrom: string, customTo: string) {
  if (!validDay(anchor)) return null;
  const date=new Date(anchor+"T00:00:00Z"); let from=anchor; let to=shiftDay(anchor,1); let group: "booking" | "day" | "month"="booking";
  if (period==="week") { from=shiftDay(anchor,-((date.getUTCDay()+6)%7)); to=shiftDay(from,7); group="day"; }
  if (period==="month") { from=anchor.slice(0,7)+"-01"; to=isoDay(new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1))); group="day"; }
  if (period==="year") { from=anchor.slice(0,4)+"-01-01"; to=String(date.getUTCFullYear()+1)+"-01-01"; group="month"; }
  if (period==="custom") { if(!validDay(customFrom) || !validDay(customTo)) return null; from=customFrom; to=shiftDay(customTo,1); group="day"; }
  const days=(Date.parse(to)-Date.parse(from))/86400000;
  if(!Number.isInteger(days)||days<1||days>366) return null;
  if(period==="custom"&&days>62)group="month";
  return {from,to,group};
}
