import { NextResponse, type NextRequest } from "next/server";
import { authConfigured } from "@/lib/supabase";
import { serverAuth } from "@/lib/supabase-server";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (authConfigured && code) {
    const auth = await serverAuth();
    const { error } = await auth.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(request.nextUrl.searchParams.get("flow") === "recovery" ? "/auth/update" : "/workspace", request.url));
  }
  return NextResponse.redirect(new URL("/auth/login?callback=invalid", request.url));
}
