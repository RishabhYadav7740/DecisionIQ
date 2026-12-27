import { createBrowserClient } from "@supabase/ssr";
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLIC_KEY ?? "";
export const authConfigured = Boolean(supabaseUrl && supabaseKey);
export const browserAuth = () => createBrowserClient(supabaseUrl, supabaseKey);
