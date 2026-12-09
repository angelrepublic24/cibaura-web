import { redirect } from "next/navigation";

/** Preserve existing bookmarks and Stripe return links. */
export default async function LegacyWalletPage({ searchParams }: { searchParams: Promise<{ stripe?: string; platform?: string }> }) {
  const { stripe, platform } = await searchParams;
  redirect(stripe === "return" || stripe === "refresh" ? `/agency/settings/wallet?stripe=${stripe}${platform === "app" ? "&platform=app" : ""}` : "/agency/earnings");
}
