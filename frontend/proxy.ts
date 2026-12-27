import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase";

export async function proxy(request: NextRequest) {
  if (!authConfigured) return NextResponse.redirect(new URL("/auth/login", request.url));
  let response = NextResponse.next({ request });
  const auth = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: values => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await auth.auth.getClaims();
  if (!data?.claims?.sub) {
    const redirect = NextResponse.redirect(new URL("/auth/login", request.url));
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return redirect;
  }
  return response;
}
export const config = { matcher: ["/workspace/:path*"] };
