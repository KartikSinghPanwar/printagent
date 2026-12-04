import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, ChevronRight, LoaderCircle, Printer, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSupabaseClient } from "@/lib/supabase";

type DemoState = "pending" | "sending" | "printed";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "PrintAgent — QR-Based Print Shop Automation Software India" },
      {
        name: "description",
        content:
          "Automate your print shop with QR-based PDF & image uploads, 1-click dashboard approval, and silent Windows background printing. No WhatsApp file sharing needed.",
      },
      { property: "og:title", content: "PrintAgent — QR-Based Print Shop Automation Software India" },
      {
        property: "og:description",
        content:
          "Automate your print shop with QR-based PDF & image uploads, 1-click dashboard approval, and silent Windows background printing. No WhatsApp file sharing needed.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://printagent.harshraghuvanshi.pro/" },
      { property: "og:image", content: "https://printagent.harshraghuvanshi.pro/og-printagent.jpg" },
      { property: "og:image:alt", content: "PrintAgent homepage showing QR-based print ordering and the live print queue." },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "PrintAgent — QR-Based Print Shop Automation Software India" },
      {
        name: "twitter:description",
        content:
          "Automate your print shop with QR-based PDF & image uploads, 1-click dashboard approval, and silent Windows background printing. No WhatsApp file sharing needed.",
      },
      { name: "twitter:image", content: "https://printagent.harshraghuvanshi.pro/og-printagent.jpg" },
      { name: "twitter:image:alt", content: "PrintAgent homepage showing QR-based print ordering and the live print queue." },
    ],
    links: [{ rel: "canonical", href: "https://printagent.harshraghuvanshi.pro/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "PrintAgent",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Windows, Web",
          url: "https://printagent.harshraghuvanshi.pro/",
          offers: {
            "@type": "Offer",
            priceCurrency: "INR",
          },
        }),
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [demoState, setDemoState] = useState<DemoState>("pending");
  const [inquiryStatus, setInquiryStatus] = useState<"idle" | "submitting" | "sent">("idle");
  const [inquiryError, setInquiryError] = useState("");
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const client = getSupabaseClient();
    if (client) {
      void client.auth.getUser().then(({ data }) => {
        if (active) setIsAuthenticated(Boolean(data.user));
      });
    }
    return () => {
      active = false;
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  function runDemo() {
    if (demoState === "sending") return;
    setDemoState("sending");
    timeoutRef.current = window.setTimeout(() => setDemoState("printed"), 1000);
  }

  function replayDemo() {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    setDemoState("pending");
  }

  async function handleInquirySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const shopName = String(formData.get("shop_name") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();

    if (!name || !phone || !message) {
      setInquiryError("Please complete your name, phone number, and message.");
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setInquiryError("Inquiry sending is temporarily unavailable. Please try again.");
      return;
    }

    setInquiryError("");
    setInquiryStatus("submitting");
    try {
      const { error } = await client.from("contact_inquiries").insert({
        name,
        phone,
        shop_name: shopName || null,
        message,
      });
      if (error) throw error;
      form.reset();
      setInquiryStatus("sent");
    } catch {
      setInquiryError("We couldn’t send your inquiry. Please try again.");
      setInquiryStatus("idle");
    }
  }

  function startAnotherInquiry() {
    setInquiryError("");
    setInquiryStatus("idle");
  }

  const accountPath = isAuthenticated ? "/dashboard" : "/login";
  const accountLabel = isAuthenticated ? "Open Dashboard" : "Shop Login";

  return (
    <main className="home-page min-h-screen w-full overflow-x-hidden bg-background text-foreground">
      <header className="sticky top-0 z-30 w-full overflow-x-hidden border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 text-sm font-bold tracking-tight"
            aria-label="PrintAgent home"
          >
            <span className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground">
              <Printer className="size-[18px]" aria-hidden="true" />
            </span>
            <span>PrintAgent</span>
          </Link>
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 text-sm text-muted-foreground lg:flex"
          >
            <a className="transition-colors hover:text-foreground" href="#how-it-works">
              How it works
            </a>
            <a className="transition-colors hover:text-foreground" href="#compare">
              Compare
            </a>
            <a className="transition-colors hover:text-foreground" href="#faq">
              FAQ
            </a>
            <a className="transition-colors hover:text-foreground" href="#contact">
              Contact
            </a>
          </nav>
          <Button asChild size="sm" className="h-9 shrink-0 px-3 sm:px-4">
            <Link to={accountPath}>
              {accountLabel}
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </header>

      <section className="w-full overflow-x-hidden" aria-labelledby="home-title">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[0.94fr_1.06fr] lg:gap-16 lg:py-24">
          <div className="max-w-xl">
            <p className="mb-6 flex items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-normal text-muted-foreground">
              <span className="size-2 rounded-full bg-success" aria-hidden="true" />
              For local print & stationery shops
            </p>
            <h1
              id="home-title"
              className="max-w-[13ch] text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.55rem]"
            >
              Stop printing from WhatsApp chats.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Customers scan your counter QR, upload PDFs or photos, and get a token. You click
              Print once—files auto-delete, and you collect Cash or your own UPI.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="h-11 justify-between gap-6 px-5">
                <a href="#contact">
                  Get PrintAgent for Your Shop
                  <ChevronRight className="size-4" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5">
                <Link to="/login">Shop Login</Link>
              </Button>
            </div>
            <p className="mt-5 max-w-xl font-mono text-[11px] leading-5 text-muted-foreground sm:text-xs">
              No customer app <span className="px-1.5">·</span> Multi-file A4 auto-merge{" "}
              <span className="px-1.5">·</span> 0% UPI commission
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-[560px]">
            <div
              aria-hidden="true"
              className="absolute inset-x-4 -bottom-2 top-2 rounded-lg border border-border bg-card"
            />
            <div className="relative overflow-hidden rounded-lg border border-border bg-card shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-md bg-muted text-foreground">
                    <Printer className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold tracking-tight">PrintAgent Queue</p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                      MAYA STATIONERY · TODAY
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                  Agent Online
                </span>
              </div>

              <div className="p-3 sm:p-4">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-2 py-4 opacity-65 sm:gap-4 sm:px-3">
                  <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                    #13
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">notes_ch4.pdf</p>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                      12p B&amp;W · Printed
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">₹24</span>
                </div>

                <div className="mt-3 rounded-md border border-border bg-background px-3 py-4 sm:px-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary font-mono text-sm font-semibold tabular-nums text-primary-foreground">
                        #14
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="break-words text-sm font-semibold leading-5">
                          id_card_front + 2 more.pdf
                        </p>
                        <p className="mt-1 font-mono text-[10px] tabular-nums text-muted-foreground">
                          9p B&amp;W · ₹18 · {demoState === "printed" ? "Printed" : "Pending"}
                        </p>
                      </div>
                    </div>
                    {demoState === "printed" ? (
                      <span className="shrink-0 rounded-full border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground">
                        Printed
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                    <p
                      aria-live="polite"
                      className="font-mono text-[10px] leading-4 text-muted-foreground"
                    >
                      {demoState === "sending"
                        ? "Sending to LaserJet…"
                        : demoState === "printed"
                          ? "Printed & Auto-Deleted ✓"
                          : "Ready for the printer"}
                    </p>
                    {demoState === "printed" ? (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={replayDemo}
                        className="h-auto px-0 py-1 text-xs"
                      >
                        <RotateCcw className="size-3" />
                        Replay demo
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={demoState === "sending"}
                        onClick={runDemo}
                        className="h-9 px-3"
                      >
                        {demoState === "sending" ? "Sending…" : "1-Click Print"}
                        {demoState === "pending" ? <ArrowRight className="size-3.5" /> : null}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border px-4 py-3 font-mono text-[10px] text-muted-foreground sm:px-5">
                <span>2 ORDERS IN QUEUE</span>
                <span className="tabular-nums">UPDATED JUST NOW</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="compare"
        className="w-full scroll-mt-20 overflow-x-hidden border-y border-border bg-card"
        aria-labelledby="compare-title"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase text-muted-foreground">
                A cleaner counter, one order at a time
              </p>
              <h2
                id="compare-title"
                className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                WhatsApp Counter vs. PrintAgent
              </h2>
            </div>
          </div>
          <div className="grid overflow-hidden rounded-lg border border-border md:grid-cols-2">
            <div className="bg-muted/70 p-5 sm:p-7">
              <p className="font-mono text-[11px] uppercase text-muted-foreground">
                The usual rush
              </p>
              <h3 className="mt-2 text-lg font-semibold tracking-tight">
                Five little interruptions per order.
              </h3>
              <ul className="mt-5 space-y-3 text-sm leading-6 text-muted-foreground">
                <li>Ask customers for WhatsApp or email</li>
                <li>Download five separate photos</li>
                <li>Count pages and adjust settings by hand</li>
                <li>Leave personal documents sitting on your PC</li>
              </ul>
            </div>
            <div className="border-t border-border bg-card p-5 md:border-l md:border-t-0 sm:p-7">
              <p className="font-mono text-[11px] uppercase text-muted-foreground">
                With PrintAgent
              </p>
              <h3 className="mt-2 text-lg font-semibold tracking-tight">
                One tidy queue. One print click.
              </h3>
              <ul className="mt-5 space-y-3 text-sm leading-6">
                <li className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden="true" />
                  One counter QR scan; no customer app
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden="true" />
                  Photos and PDFs auto-merge into A4 pages
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden="true" />
                  Locked PDFs caught before upload
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden="true" />
                  One-click silent print to your B&amp;W or color printer
                </li>
                <li className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden="true" />
                  Files auto-delete after printing
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="w-full scroll-mt-20 overflow-x-hidden"
        aria-labelledby="steps-title"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-8 max-w-xl">
            <p className="font-mono text-[11px] uppercase text-muted-foreground">
              From scan to collection
            </p>
            <h2 id="steps-title" className="mt-2 text-3xl font-semibold tracking-tight">
              How it works
            </h2>
          </div>
          <div className="grid overflow-hidden rounded-lg border border-border md:grid-cols-3">
            <article className="p-5 sm:p-7">
              <p className="font-mono text-sm tabular-nums text-muted-foreground">01</p>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">Scan &amp; Upload</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Customers scan your shop&apos;s QR standee. It opens in their browser—no login, no
                app install.
              </p>
            </article>
            <article className="border-t border-border p-5 md:border-l md:border-t-0 sm:p-7">
              <p className="font-mono text-sm tabular-nums text-muted-foreground">02</p>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">Auto-Merge &amp; Token</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                PDFs and photos merge into one A4 file with page count, total price, and a daily
                token number.
              </p>
            </article>
            <article className="border-t border-border p-5 md:border-l md:border-t-0 sm:p-7">
              <p className="font-mono text-sm tabular-nums text-muted-foreground">03</p>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">
                1-Click Print &amp; Collect
              </h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Print silently from the local Windows agent, then collect Cash or your own UPI QR.
                The file is deleted after printing.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section
        id="faq"
        className="w-full scroll-mt-20 overflow-x-hidden border-y border-border bg-card"
        aria-labelledby="faq-title"
      >
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="font-mono text-[11px] uppercase text-muted-foreground">Questions</p>
            <h2 id="faq-title" className="mt-2 text-3xl font-semibold tracking-tight">
              Straight answers.
            </h2>
            <a
              className="mt-5 inline-flex items-center gap-1 text-sm text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground"
              href="#contact"
            >
              Have another question? Ask below <span aria-hidden="true">↓</span>
            </a>
          </div>
          <div className="border-t border-border">
            <details className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                Do customers need to download an app or log in?
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">
                No. The shop QR opens the order page directly in the customer&apos;s browser.
              </p>
            </details>
            <details className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                How do I receive customer payments—is there any commission?
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">
                Collect Cash or your own UPI payment directly. PrintAgent does not take a commission
                on UPI.
              </p>
            </details>
            <details className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                What happens to sensitive documents like IDs and bank statements?
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">
                Files are kept in private storage for the order and automatically removed after
                printing.
              </p>
            </details>
            <details className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                Will it work with my existing B&amp;W Laser and Color printers?
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">
                Yes. The local Windows agent sends jobs to the printers already configured on your
                PC.
              </p>
            </details>
            <details className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                Can customers upload multiple photos and PDFs in one order?
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-5 pr-8 text-sm leading-6 text-muted-foreground">
                Yes. Multiple PDFs and photos are combined into one A4-ready print file.
              </p>
            </details>
          </div>
        </div>
      </section>

      <section
        id="contact"
        className="w-full scroll-mt-20 overflow-x-hidden"
        aria-labelledby="contact-title"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid overflow-hidden rounded-lg border border-border md:grid-cols-2">
            <div className="bg-primary p-6 text-primary-foreground sm:p-9">
              <p className="font-mono text-[11px] uppercase">Get started</p>
              <h2
                id="contact-title"
                className="mt-3 max-w-sm text-3xl font-semibold leading-tight tracking-tight"
              >
                Set up PrintAgent at your shop.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-primary-foreground/75">
                Request a live demo, get your counter QR set up, or ask a question directly.
              </p>
              <ul className="mt-8 space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Works on any Windows PC + existing printer
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  5-minute remote setup
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Direct support—no bots
                </li>
              </ul>
            </div>
            <div className="bg-card p-6 sm:p-9">
              {inquiryStatus === "sent" ? (
                <div className="space-y-5" role="status" aria-live="polite">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-foreground">
                      <Check className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold">Message received</p>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        Thanks for reaching out. Your inquiry has been sent.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="link"
                    onClick={startAnotherInquiry}
                    className="h-auto px-0 py-1 text-sm"
                  >
                    Send another message
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(event) => void handleInquirySubmit(event)}
                  aria-busy={inquiryStatus === "submitting"}
                >
                  <div>
                    <Label htmlFor="inquiry-name">Your Name</Label>
                    <Input
                      id="inquiry-name"
                      name="name"
                      autoComplete="name"
                      required
                      disabled={inquiryStatus === "submitting"}
                      className="mt-1.5 bg-background"
                    />
                  </div>
                  <div>
                    <Label htmlFor="inquiry-phone">Phone / WhatsApp Number</Label>
                    <Input
                      id="inquiry-phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      required
                      disabled={inquiryStatus === "submitting"}
                      className="mt-1.5 bg-background"
                    />
                  </div>
                  <div>
                    <Label htmlFor="inquiry-shop">
                      Shop Name &amp; City{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="inquiry-shop"
                      name="shop_name"
                      autoComplete="organization"
                      disabled={inquiryStatus === "submitting"}
                      className="mt-1.5 bg-background"
                    />
                  </div>
                  <div>
                    <Label htmlFor="inquiry-message">Message / Question</Label>
                    <Textarea
                      id="inquiry-message"
                      name="message"
                      required
                      rows={3}
                      disabled={inquiryStatus === "submitting"}
                      className="mt-1.5 bg-background"
                    />
                  </div>
                  {inquiryError ? (
                    <p className="text-sm text-destructive" role="alert">
                      {inquiryError}
                    </p>
                  ) : null}
                  <Button
                    type="submit"
                    disabled={inquiryStatus === "submitting"}
                    className="h-11 w-full justify-between px-4"
                  >
                    {inquiryStatus === "submitting" ? (
                      <>
                        Sending inquiry…
                        <LoaderCircle className="size-4 animate-spin" />
                      </>
                    ) : (
                      <>
                        Send Inquiry <ArrowRight className="size-4" />
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="w-full overflow-x-hidden border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-7 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-2">
            <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <span className="grid size-7 place-items-center rounded bg-primary text-primary-foreground">
                <Printer className="size-3.5" aria-hidden="true" />
              </span>
              PrintAgent
            </Link>
            <p className="text-xs text-muted-foreground">Print orders, without the chat shuffle.</p>
            <p className="font-mono text-[10px] tabular-nums text-muted-foreground">
              © 2026 PrintAgent
            </p>
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"
          >
            <a className="hover:text-foreground" href="#how-it-works">
              How it works
            </a>
            <a className="hover:text-foreground" href="#faq">
              FAQ
            </a>
            <a className="hover:text-foreground" href="#contact">
              Contact
            </a>
            <Link className="hover:text-foreground" to="/login">
              Shop Login
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
