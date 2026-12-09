import { z } from "zod";
import { Api } from "@/shared/api/client";

const item = z.object({ key: z.string(), bookingId: z.string().nullable(), occurredAt: z.string(), earnedCents: z.number().int(), bookingTotalCents: z.number().int().nullable(), state: z.string().nullable(), carLabel: z.string(), bookingCount: z.number().int() });
const schema = z.object({ from: z.string(), to: z.string(), group: z.enum(["booking","day","month"]), timeZone: z.string(), currency: z.string(), earnedCents: z.number().int(), grossBookingCents: z.number().int(), bookingCount: z.number().int(), truncated: z.boolean(), items: z.array(item) });
export type EarningsActivity = z.infer<typeof schema>;
export type EarningsActivityItem = z.infer<typeof item>;
export interface EarningsActivityFilter { from: string; to: string; group: "booking" | "day" | "month"; search?: string; state?: string }
export async function getEarningsActivity(filters: EarningsActivityFilter) {
  const response = await Api.get<unknown>("/agency/wallet/earnings/activity", { params: filters });
  return schema.parse(response.data);
}

export async function getEarningsActivityBounds() {
  const response = await Api.get<unknown>("/agency/wallet/earnings/activity/bounds");
  return z.object({firstDate: z.string().nullable(),lastDate: z.string().nullable(),dates: z.array(z.string())}).parse(response.data);
}
