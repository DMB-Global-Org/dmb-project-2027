import { redirect } from "next/navigation";
import { MY_PROFILE_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { MyProfile } from "@/lib/graphql/types";
import { requireViewer } from "@/lib/graphql/viewer";

/**
 * The Partner profile behind the pages of "My profile". A SuperAdministrator
 * has none and is sent to the security page.
 */
export async function loadProfile(): Promise<MyProfile> {
  await requireViewer();
  const { myProfile } = await serverGql<{ myProfile: MyProfile | null }>(MY_PROFILE_QUERY);
  if (!myProfile) redirect("/profile/security");
  return myProfile;
}
