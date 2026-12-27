import { notFound } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
export default async function AuthPage({ params, searchParams }: { params: Promise<{ mode: string }>; searchParams: Promise<{ callback?: string }> }) {
  const { mode } = await params;
  if (mode !== "login" && mode !== "register" && mode !== "reset" && mode !== "update") notFound();
  return <AuthForm mode={mode} callbackFailed={(await searchParams).callback === "invalid"} />;
}
