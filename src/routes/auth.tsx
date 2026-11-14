import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

type AuthSearch = { redirect?: string | undefined };

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in · NEXORA" },
      { name: "description", content: "Sign in to your NEXORA organization workspace." },
      { property: "og:title", content: "Sign in · NEXORA" },
      { property: "og:description", content: "Secure access to your NEXORA operations workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "forgot">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const safeDestination = redirect?.startsWith("/") && !redirect.startsWith("//") && !redirect.includes("\\") ? redirect : "/";

  async function continueToDestination() {
    switch (safeDestination) {
      case "/projects": await navigate({ to: "/projects" }); break;
      case "/tasks": await navigate({ to: "/tasks" }); break;
      case "/workflows": await navigate({ to: "/workflows" }); break;
      case "/approvals": await navigate({ to: "/approvals" }); break;
      case "/team": await navigate({ to: "/team" }); break;
      case "/activity": await navigate({ to: "/activity" }); break;
      case "/settings": await navigate({ to: "/settings" }); break;
      default: await navigate({ to: "/" });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: displayName.trim() },
            emailRedirectTo: window.location.origin + safeDestination,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setConfirmationSent(true);
          return;
        }
        await continueToDestination();
        return;
      }
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Password reset link sent. Check your email.");
        setMode("sign-in");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await continueToDestination();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn't complete that request.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSocialSignIn(provider: "google" | "lovable") {
    setBusy(true);
    try {
      window.sessionStorage.setItem("nexora-auth-destination", safeDestination);
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) {
        window.sessionStorage.removeItem("nexora-auth-destination");
        throw result.error;
      }
      if (!result.redirected) await continueToDestination();
    } catch (error) {
      window.sessionStorage.removeItem("nexora-auth-destination");
      toast.error(error instanceof Error ? error.message : "Sign-in is unavailable right now.");
      setBusy(false);
    }
  }

  const title = mode === "sign-up" ? "Start with a clear view." : mode === "forgot" ? "Reset your password." : "Good work starts here.";
  const subtitle = mode === "sign-up" ? "Create your secure workspace account." : mode === "forgot" ? "We’ll send a secure reset link to your email." : "Your team’s work, moving in one direction.";

  return (
    <main className="nexora-auth min-h-screen bg-background text-foreground">
      <section className="nexora-auth-aside relative hidden min-h-screen overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:px-14 lg:py-11 xl:px-20">
        <div className="absolute inset-0 opacity-[0.12]" aria-hidden="true">
          <div className="nexora-auth-grid absolute inset-0" />
          <div className="nexora-auth-line absolute left-[16%] top-[32%] h-px w-[75%] rotate-[-29deg] bg-sidebar-primary" />
          <div className="nexora-auth-line absolute left-[22%] top-[67%] h-px w-[72%] rotate-[-29deg] bg-sidebar-primary" />
        </div>
        <BrandMark />
        <div className="relative z-10 max-w-lg pb-10">
          <div className="mb-7 flex items-center gap-3 text-sm font-medium text-sidebar-primary">
            <span className="h-px w-8 bg-sidebar-primary" /> OPERATIONS, IN FOCUS
          </div>
          <h1 className="font-display text-5xl font-semibold leading-[1.12] xl:text-6xl">{title}</h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-sidebar-foreground/70">{subtitle}</p>
        </div>
        <div className="relative z-10 flex items-center justify-between border-t border-sidebar-border pt-6 text-xs text-sidebar-foreground/60">
          <span>© 2026 NEXORA</span>
          <span className="flex items-center gap-2"><ShieldCheck className="size-4" /> Secure organization access</span>
        </div>
      </section>

      <section className="flex min-h-screen flex-1 flex-col px-5 py-6 sm:px-10 lg:w-[54%] lg:px-12 lg:py-10">
        <header className="flex items-center justify-between">
          <div className="lg:hidden"><BrandMark compact /></div>
          <div className="hidden lg:block" />
          <div className="text-sm text-muted-foreground">
            {mode === "sign-up" ? "Already have an account?" : "New to NEXORA?"}{" "}
            <button type="button" onClick={() => { setMode(mode === "sign-up" ? "sign-in" : "sign-up"); setConfirmationSent(false); }} className="font-semibold text-primary hover:underline">
              {mode === "sign-up" ? "Sign in" : "Create account"}
            </button>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-12">
          <div className="mb-8">
            <div className="mb-5 inline-flex size-12 items-center justify-center rounded-md border border-border bg-card text-primary shadow-sm">
              {mode === "forgot" ? <KeyRound className="size-5" /> : <LockKeyhole className="size-5" />}
            </div>
            <p className="mb-2 text-xs font-semibold uppercase text-primary">NEXORA WORKSPACE</p>
            <h2 className="font-display text-3xl font-bold tracking-tight">{mode === "sign-up" ? "Create your account" : mode === "forgot" ? "Forgot password?" : "Welcome back"}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{mode === "sign-up" ? "Set up your access to your team’s operations." : mode === "forgot" ? "Enter your work email and we’ll take it from there." : "Sign in to pick up where your team left off."}</p>
          </div>

          {confirmationSent ? (
            <div role="status" className="border border-primary/25 bg-accent/40 p-5">
              <p className="font-semibold">Confirm your email</p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">We sent a confirmation link to <span className="font-medium text-foreground">{email}</span>. Open it to activate your NEXORA account.</p>
              <Button variant="outline" className="mt-5 w-full" onClick={() => { setMode("sign-in"); setConfirmationSent(false); }}>Return to sign in</Button>
            </div>
          ) : (
            <>
              {mode !== "forgot" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void handleSocialSignIn("google")} className="h-11 bg-background font-medium text-foreground shadow-none hover:bg-muted">
                    <GoogleMark /> Continue with Google
                  </Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void handleSocialSignIn("lovable")} className="h-11 bg-background font-medium text-foreground shadow-none hover:bg-muted">
                    <span aria-hidden="true" className="flex size-[18px] items-center justify-center rounded-sm bg-foreground text-[11px] font-bold text-background">L</span> Continue with Lovable
                  </Button>
                </div>
              )}
              {mode !== "forgot" && <div className="my-6 flex items-center gap-3"><span className="h-px flex-1 bg-border" /><span className="text-[11px] font-medium uppercase text-muted-foreground">or with email</span><span className="h-px flex-1 bg-border" /></div>}

              <form className="space-y-4" onSubmit={handleSubmit}>
                {mode === "sign-up" && <div className="space-y-2"><Label htmlFor="display-name">Your name</Label><Input id="display-name" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={80} required placeholder="Alex Morgan" /></div>}
                <div className="space-y-2"><Label htmlFor="email">Work email</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="email" className="pl-10" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} placeholder="you@company.com" /></div></div>
                {mode !== "forgot" && <div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="password">Password</Label>{mode === "sign-in" && <button type="button" onClick={() => setMode("forgot")} className="text-xs font-medium text-primary hover:underline">Forgot password?</button>}</div><div className="relative"><Input id="password" className="pr-10" type={showPassword ? "text" : "password"} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "sign-up" ? 8 : undefined} maxLength={128} placeholder={mode === "sign-up" ? "At least 8 characters" : "Enter your password"} /><button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>}
                <Button type="submit" disabled={busy} className="mt-2 h-11 w-full font-semibold">
                  {busy ? <LoaderCircle className="size-4 animate-spin" /> : mode === "sign-up" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
                  {!busy && mode !== "forgot" && <ArrowRight className="size-4" />}
                </Button>
              </form>
              {mode === "forgot" && <button type="button" onClick={() => setMode("sign-in")} className="mt-5 flex w-full items-center justify-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back to sign in</button>}
            </>
          )}
        </div>
        <footer className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Protected by secure authentication</footer>
      </section>
    </main>
  );
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return <div className="relative z-10 flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-sm bg-sidebar-primary text-sidebar-primary-foreground"><span className="h-4 w-4 rotate-45 border-2 border-current" /></span><span className={`font-display font-bold tracking-wide ${compact ? "text-lg text-foreground" : "text-xl"}`}>NEXORA</span></div>;
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}