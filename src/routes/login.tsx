import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { LockKeyhole, LoaderCircle, Mail, Printer } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabaseClient } from "@/lib/supabase";

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Shopkeeper Sign In | PrintAgent" },
      { name: "description", content: "Sign in to manage your print shop's live order queue." },
      { property: "og:title", content: "Shopkeeper Sign In | PrintAgent" },
      { property: "og:description", content: "Sign in to manage your print shop's live order queue." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const client = getSupabaseClient();
    if (!client) return;
    const { data, error } = await client.auth.getUser();
    if (!error && data.user) throw redirect({ to: "/dashboard" });
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isConnected = Boolean(getSupabaseClient());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = getSupabaseClient();
    if (!client) {
      setMessage("Connect your existing database in Project Settings → General → External Supabase to sign in.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setMessage("We couldn’t sign you in. Check your email and password, then try again.");
      setIsSubmitting(false);
      return;
    }

    await navigate({ to: "/dashboard", replace: true });
    setIsSubmitting(false);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-md">
        <div className="mb-7 flex items-center justify-center gap-2 text-sm font-bold tracking-wide">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Printer className="size-5" /></span>
          PrintAgent
        </div>
        <section className="rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Shopkeeper access</p>
          <h1 className="mt-2 text-2xl font-bold">Sign in to your shop</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">View incoming print orders and keep your counter moving.</p>

          {!isConnected ? (
            <div className="mt-5 rounded-md border border-warning/40 bg-warning/15 p-3 text-sm leading-5 text-foreground" role="status">
              Connect your existing database in Project Settings → General → External Supabase before signing in.
            </div>
          ) : null}

          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@shop.com"
                  className="pl-9"
                  disabled={!isConnected || isSubmitting}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative mt-1.5">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="pl-9"
                  disabled={!isConnected || isSubmitting}
                />
              </div>
            </div>
            {message ? <p className="text-sm text-destructive" role="alert">{message}</p> : null}
            <Button type="submit" size="lg" disabled={!isConnected || isSubmitting} className="mt-2 h-11 w-full font-bold">
              {isSubmitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </section>
        <p className="mt-5 text-center text-xs text-muted-foreground">Use the email and password for your shopkeeper account.</p>
      </div>
    </main>
  );
}