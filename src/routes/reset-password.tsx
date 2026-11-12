import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Reset password · NEXORA" },
    { name: "description", content: "Set a new password for your NEXORA account." },
    { property: "og:title", content: "Reset password · NEXORA" },
    { property: "og:description", content: "Securely set a new NEXORA account password." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("type") === "recovery") setRecovery(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    setLoading(false);
    return () => data.subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) toast.error(error.message);
    else {
      toast.success("Your password has been updated.");
      await navigate({ to: "/auth" });
    }
    setBusy(false);
  }

  return <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10 text-foreground"><div className="w-full max-w-md"><div className="mb-8 flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-sm bg-primary text-primary-foreground"><span className="size-4 rotate-45 border-2 border-current" /></span><span className="font-display text-lg font-bold">NEXORA</span></div><div className="mb-7"><span className="mb-5 flex size-12 items-center justify-center rounded-md border border-border bg-card text-primary"><KeyRound className="size-5" /></span><h1 className="font-display text-3xl font-bold">Set a new password</h1><p className="mt-2 text-sm text-muted-foreground">Choose a password you haven’t used before.</p></div>{loading ? <p className="text-sm text-muted-foreground">Checking your secure reset link…</p> : recovery ? <form onSubmit={handleSubmit} className="space-y-4"><div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></div><Button type="submit" disabled={busy} className="h-11 w-full">{busy && <LoaderCircle className="size-4 animate-spin" />}Update password</Button></form> : <div className="space-y-4"><p role="alert" className="text-sm text-destructive">This reset link is missing or has expired. Request a new one to continue.</p><Button className="w-full" onClick={() => void navigate({ to: "/auth" })}>Return to sign in</Button></div>}<div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Secure account recovery</div></div></main>;
}