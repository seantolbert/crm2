import type { Metadata } from "next";
import { Wordmark } from "@/components/shared/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-5"
      style={{ paddingTop: "calc(var(--safe-top) + 96px)", paddingBottom: "calc(var(--safe-bottom) + 34px)" }}
    >
      <Wordmark />
      <h1 className="mt-10 text-page font-semibold">Sign in</h1>
      <p className="mt-1 text-[13.5px] text-muted-foreground">Your territory, route and pipeline in one place.</p>
      <LoginForm next={next} />
    </main>
  );
}
