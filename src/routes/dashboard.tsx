import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Clock3,
  LoaderCircle,
  LogOut,
  Printer,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { getSupabaseClient } from "@/lib/supabase";
import { isAgentOnline } from "@/lib/shop-status";

interface Shop {
  id: string;
  shop_name: string;
  agent_last_seen: string | null;
}

type JobStatus = "pending" | "approved" | "printing" | "completed" | "failed" | "cancelled";

interface PrintJob {
  id: string;
  shop_id: string;
  token_number: number;
  file_path: string;
  file_name: string;
  total_pages: number;
  page_range: string;
  printable_pages: number;
  is_color: boolean;
  is_duplex: boolean;
  copies: number;
  total_price: number;
  status: JobStatus;
  created_at: string;
}

interface CompletedSummary {
  jobs: PrintJob[];
  total: number;
}

type DashboardState = "loading" | "ready" | "missing-shop" | "error" | "connection";

const jobFields = "id, shop_id, token_number, file_path, file_name, total_pages, page_range, printable_pages, is_color, is_duplex, copies, total_price, status, created_at";

export const Route = createFileRoute("/dashboard")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Live Print Queue | PrintAgent" },
      { name: "description", content: "Manage incoming print orders and track today's completed jobs." },
      { property: "og:title", content: "Live Print Queue | PrintAgent" },
      { property: "og:description", content: "Manage incoming print orders and track today's completed jobs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const client = getSupabaseClient();
    if (!client) throw redirect({ to: "/login" });
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/login" });
    return { userId: data.user.id };
  },
  component: ShopDashboard,
});

function ShopDashboard() {
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dashboardState, setDashboardState] = useState<DashboardState>("loading");
  const [shop, setShop] = useState<Shop | null>(null);
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [completed, setCompleted] = useState<CompletedSummary>({ jobs: [], total: 0 });
  const [loadError, setLoadError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busyJobs, setBusyJobs] = useState<Set<string>>(() => new Set());
  const [now, setNow] = useState(() => Date.now());
  const [completedOpen, setCompletedOpen] = useState(false);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setDashboardState("connection");
      return;
    }

    let active = true;
    let channel: ReturnType<typeof client.channel> | undefined;

    async function loadShop() {
      const { data, error } = await client
        .from("shops")
        .select("id, shop_name, agent_last_seen")
        .eq("owner_id", userId)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setLoadError("We couldn’t load your shop details.");
        setDashboardState("error");
        return;
      }
      if (!data) {
        setDashboardState("missing-shop");
        return;
      }

      const currentShop = data as Shop;
      setShop(currentShop);
      setDashboardState("ready");

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayIso = today.toISOString();

      async function refreshCompleted() {
        const { data: completedRows } = await client
          .from("print_jobs")
          .select(jobFields)
          .eq("shop_id", currentShop.id)
          .eq("status", "completed")
          .gte("created_at", todayIso)
          .order("created_at", { ascending: false });
        if (!active) return;
        const rows = (completedRows ?? []) as PrintJob[];
        setCompleted({
          jobs: rows,
          total: rows.reduce((sum, job) => sum + Number(job.total_price || 0), 0),
        });
      }

      const queueQuery = client
        .from("print_jobs")
        .select(jobFields)
        .eq("shop_id", currentShop.id)
        .in("status", ["pending", "approved", "printing", "failed"])
        .order("created_at", { ascending: false })
        .limit(100);

      channel = client
        .channel(`shop-queue-${currentShop.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "print_jobs", filter: `shop_id=eq.${currentShop.id}` },
          (payload) => {
            if (payload.eventType === "INSERT") {
              const incoming = payload.new as PrintJob;
              if (incoming.status === "pending") playPrintChime();
              if (incoming.status === "completed") void refreshCompleted();
              if (incoming.status !== "cancelled" && incoming.status !== "completed") {
                setJobs((current) => [incoming, ...current.filter((job) => job.id !== incoming.id)]);
              }
              return;
            }

            if (payload.eventType === "UPDATE") {
              const updated = payload.new as PrintJob;
              if (updated.status === "completed" || updated.status === "cancelled") {
                setJobs((current) => current.filter((job) => job.id !== updated.id));
              } else {
                setJobs((current) => {
                  const exists = current.some((job) => job.id === updated.id);
                  return exists
                    ? current.map((job) => job.id === updated.id ? updated : job)
                    : [updated, ...current];
                });
              }
              void refreshCompleted();
              return;
            }

            const removed = payload.old as Partial<PrintJob>;
            if (removed.id) setJobs((current) => current.filter((job) => job.id !== removed.id));
          },
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "shops", filter: `id=eq.${currentShop.id}` },
          (payload) => setShop((current) => current ? { ...current, agent_last_seen: (payload.new as Shop).agent_last_seen } : current),
        )
        .subscribe();

      const [{ data: queueRows }] = await Promise.all([queueQuery, refreshCompleted()]);
      if (!active) return;
      const fetchedJobs = (queueRows ?? []) as PrintJob[];
      setJobs((current) => {
        const merged = new Map(fetchedJobs.map((job) => [job.id, job]));
        for (const job of current) merged.set(job.id, job);
        return [...merged.values()].sort((left, right) => right.created_at.localeCompare(left.created_at));
      });
    }

    void loadShop();
    const clockInterval = window.setInterval(() => setNow(Date.now()), 5000);
    return () => {
      active = false;
      window.clearInterval(clockInterval);
      if (channel) void client.removeChannel(channel);
    };
  }, [userId]);

  const agentOnline = isAgentOnline(shop?.agent_last_seen ?? null, now);

  async function signOut() {
    const client = getSupabaseClient();
    await queryClient.cancelQueries();
    queryClient.clear();
    if (client) await client.auth.signOut();
    await navigate({ to: "/login", replace: true });
  }

  async function updateJob(job: PrintJob, nextStatus: "approved" | "cancelled") {
    const client = getSupabaseClient();
    if (!client || !shop) return;
    setBusyJobs((current) => new Set(current).add(job.id));
    setActionMessage("");

    const { error } = await client
      .from("print_jobs")
      .update({ status: nextStatus })
      .eq("id", job.id)
      .eq("shop_id", shop.id)
      .select("id")
      .single();

    if (error) {
      setActionMessage("That order couldn’t be updated. Please try again.");
      setBusyJobs((current) => {
        const next = new Set(current);
        next.delete(job.id);
        return next;
      });
      return;
    }

    if (nextStatus === "cancelled") {
      setJobs((current) => current.filter((item) => item.id !== job.id));
      const { error: removeError } = await client.storage.from("print-files").remove([job.file_path]);
      setActionMessage(removeError ? "Order cancelled. Its file still needs to be removed from storage." : `Order #${job.token_number} cancelled.`);
    } else {
      setJobs((current) => current.map((item) => item.id === job.id ? { ...item, status: "approved" } : item));
      setActionMessage(`Order #${job.token_number} sent to the printer.`);
    }

    setBusyJobs((current) => {
      const next = new Set(current);
      next.delete(job.id);
      return next;
    });
  }

  if (dashboardState === "loading") {
    return <DashboardMessage icon={<LoaderCircle className="size-6 animate-spin" />} title="Loading your shop…" />;
  }
  if (dashboardState === "connection") {
    return <DashboardMessage icon={<AlertCircle className="size-6" />} title="Connect the existing database to open your queue." detail="Open Project Settings → General → External Supabase and connect your existing project." />;
  }
  if (dashboardState === "missing-shop") {
    return <DashboardMessage icon={<Printer className="size-6" />} title="No shop is linked to this account." detail="Sign in with the shopkeeper account associated with your shop." />;
  }
  if (dashboardState === "error") {
    return <DashboardMessage icon={<AlertCircle className="size-6" />} title={loadError || "We couldn’t load your shop."} />;
  }
  if (!shop) return null;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><Printer className="size-5" /></span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{shop.shop_name}</p>
              <Badge
                variant={agentOnline ? "default" : "destructive"}
                className={`mt-1 gap-1.5 ${agentOnline ? "bg-agent-online text-agent-online-foreground hover:bg-agent-online" : "bg-agent-offline text-agent-offline-foreground hover:bg-agent-offline"}`}
              >
                <span className={`size-1.5 rounded-full ${agentOnline ? "bg-agent-online-foreground" : "bg-agent-offline-foreground"}`} />
                {agentOnline ? "Agent Online" : "Agent Offline"}
              </Badge>
            </div>
          </div>
          <Button type="button" variant="outline" onClick={() => void signOut()} className="shrink-0">
            <LogOut className="size-4" />
            <span className="hidden sm:inline">Logout</span>
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
        <section className="mb-8 grid grid-cols-2 gap-3 sm:max-w-lg">
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Completed today</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{completed.jobs.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">print orders</p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Earned today</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{formatRupees(completed.total)}</p>
            <p className="mt-1 text-xs text-muted-foreground">completed orders</p>
          </div>
        </section>

        <section aria-labelledby="queue-heading">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Live queue</p>
              <h1 id="queue-heading" className="mt-1 text-2xl font-bold">Print orders</h1>
            </div>
            <Badge variant="secondary" className="font-mono">{jobs.length} active</Badge>
          </div>
          {actionMessage ? <p className="mb-4 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground" role="status">{actionMessage}</p> : null}
          {jobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-5 py-12 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-lg bg-muted text-muted-foreground"><Clock3 className="size-5" /></span>
              <h2 className="mt-4 font-semibold">No orders waiting</h2>
              <p className="mt-1 text-sm text-muted-foreground">New print jobs will appear here as they arrive.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <QueueCard key={job.id} job={job} busy={busyJobs.has(job.id)} onUpdate={(status) => void updateJob(job, status)} />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10 border-t border-border pt-5" aria-label="Completed orders">
          <Collapsible open={completedOpen} onOpenChange={setCompletedOpen}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="w-full justify-between px-0 text-left">
                <span className="flex items-center gap-2 text-base font-bold"><BadgeCheck className="size-4 text-success" /> Completed today <Badge variant="secondary" className="font-mono">{completed.jobs.length}</Badge></span>
                <span className="font-mono text-sm text-muted-foreground">{formatRupees(completed.total)}</span>
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 space-y-2">
              {completed.jobs.length ? completed.jobs.map((job) => <CompletedRow key={job.id} job={job} />) : (
                <p className="py-4 text-sm text-muted-foreground">No completed prints today.</p>
              )}
            </CollapsibleContent>
          </Collapsible>
        </section>
      </div>
    </main>
  );
}

function QueueCard({ job, busy, onUpdate }: { job: PrintJob; busy: boolean; onUpdate: (status: "approved" | "cancelled") => void }) {
  const canCancel = job.status === "pending" || job.status === "failed";
  const canApprove = job.status === "pending" || job.status === "failed";
  const actionLabel = job.status === "failed" ? "Retry Print" : "1-Click Print";

  return (
    <article className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-muted font-mono text-sm font-bold tabular-nums">#{job.token_number}</span>
          <div className="min-w-0">
            <h2 className="break-all text-sm font-bold">{job.file_name}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{job.printable_pages} of {job.total_pages} pages · {job.page_range}</p>
          </div>
        </div>
        <StatusBadge status={job.status} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge variant={job.is_color ? "secondary" : "outline"}>{job.is_color ? "Color" : "B&W"}</Badge>
        {job.is_duplex ? <Badge variant="secondary">Duplex</Badge> : null}
        <Badge variant="outline">{job.copies} {job.copies === 1 ? "copy" : "copies"}</Badge>
        <span className="ml-auto font-mono text-base font-bold tabular-nums">{formatRupees(job.total_price)}</span>
      </div>

      {canApprove || canCancel ? (
        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
          {canApprove ? (
            <Button type="button" disabled={busy} onClick={() => onUpdate("approved")} className="flex-1">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : job.status === "failed" ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
              {actionLabel}
            </Button>
          ) : null}
          {canCancel ? (
            <Button type="button" variant="outline" disabled={busy} onClick={() => onUpdate("cancelled")} className="flex-1">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <X className="size-4" />}
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function CompletedRow({ job }: { job: PrintJob }) {
  return (
    <article className="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-0">
      <span className="font-mono text-sm font-bold">#{job.token_number}</span>
      <span className="min-w-0 flex-1 truncate text-sm">{job.file_name}</span>
      <span className="text-xs text-muted-foreground">{job.printable_pages} pages</span>
      <span className="font-mono text-sm font-semibold">{formatRupees(job.total_price)}</span>
      <Badge variant="secondary" className="gap-1"><Check className="size-3" />Done</Badge>
    </article>
  );
}

function StatusBadge({ status }: { status: JobStatus }) {
  const variant = status === "failed" ? "destructive" : status === "completed" ? "secondary" : status === "pending" ? "default" : "outline";
  return <Badge variant={variant} className={status === "completed" ? "bg-success text-success-foreground" : "capitalize"}>{status}</Badge>;
}

function DashboardMessage({ icon, title, detail }: { icon: ReactNode; title: string; detail?: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-10 text-foreground">
      <section className="w-full max-w-sm text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-xl bg-accent text-accent-foreground">{icon}</span>
        <h1 className="mt-5 text-xl font-bold leading-snug">{title}</h1>
        {detail ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p> : null}
      </section>
    </main>
  );
}

function formatRupees(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(amount);
}

function playPrintChime() {
  try {
    const audio = new window.AudioContext();
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, audio.currentTime + 0.14);
    volume.gain.setValueAtTime(0.0001, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.2);
    oscillator.connect(volume);
    volume.connect(audio.destination);
    void audio.resume();
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.21);
    oscillator.onended = () => void audio.close();
  } catch {
    // Audio is optional when browser policies or hardware prevent playback.
  }
}