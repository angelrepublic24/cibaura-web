import { redirect } from "next/navigation";
import {
  settingsHrefWithQuery,
  type SettingsSearchParams,
} from "@/modules/account/helpers/settings-routes";
import { SettingsOverview } from "@/modules/account/components/settings-overview";

export default async function SettingsIndex({
  searchParams,
}: {
  searchParams: Promise<SettingsSearchParams>;
}) {
  const params = await searchParams;
  if (Object.keys(params).length)
    redirect(settingsHrefWithQuery("/account/settings/profile", params));
  return <SettingsOverview />;
}
