import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/db/database.types";

/** False in demo mode (no Supabase env): the app then runs on seed data, local only. */
export const supabaseConfigured = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
