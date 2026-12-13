/** The signed-in person's FL link, read with the service role (the key columns
 *  are not client-selectable, migration 025). Server only. */
import { createServiceClient } from "@/lib/supabase/server";
import { decryptKey } from "@/lib/llm/encrypt";

export interface FlLink {
  baseUrl: string;
  journalId: string | null;
  journalName: string | null;
  token: string;
}

export async function getFlLink(profileId: string): Promise<FlLink | null> {
  const { data } = await createServiceClient()
    .from("fl_links")
    .select("base_url, journal_id, journal_name, token_ciphertext, token_iv")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!data) return null;
  return {
    baseUrl: data.base_url,
    journalId: data.journal_id,
    journalName: data.journal_name,
    token: await decryptKey(data.token_ciphertext, data.token_iv),
  };
}
