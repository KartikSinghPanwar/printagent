import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  BadgeCheck,
  ChevronDown,
  Clock3,
  FileCheck2,
  FileUp,
  LoaderCircle,
  Minus,
  Plus,
  Printer,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  calculatePrintPrice,
  getRemainingSeconds,
  makeSafePdfFileName,
  parsePageRange,
  preparePrintFile,
  SESSION_MILLISECONDS,
  SESSION_SECONDS,
  type PreparedPrintFile,
} from "@/lib/print-order";
import { getSupabaseClient } from "@/lib/supabase";

interface Shop {
  id: string;
  shop_name: string;
  area: string;
  bw_price: number;
  color_price: number;
  duplex_price: number;
}

interface Receipt {
  tokenNumber: number;
  totalPrice: number;
}

type ShopState = "loading" | "ready" | "offline" | "connection" | "error";

export const Route = createFileRoute("/s/$shopCode")({
  head: () => ({
    meta: [
      { title: "Place a Print Order | CounterPrint" },
      { name: "description", content: "Upload a file and place a print order at your local counter." },
      { property: "og:title", content: "Place a Print Order | CounterPrint" },
      { property: "og:description", content: "Prepare and price a print order for collection at the counter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CustomerPrintPage,
});

function CustomerPrintPage() {
  const { shopCode } = Route.useParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [shopState, setShopState] = useState<ShopState>("loading");
  const [shop, setShop] = useState<Shop | null>(null);
  const [shopError, setShopError] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(SESSION_SECONDS);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preparedFile, setPreparedFile] = useState<PreparedPrintFile | null>(null);
  const [fileError, setFileError] = useState("");
  const [isPreparing, setIsPreparing] = useState(false);
  const [isColor, setIsColor] = useState(false);
  const [copies, setCopies] = useState(1);
  const [customSettingsOpen, setCustomSettingsOpen] = useState(false);
  const [rangeMode, setRangeMode] = useState<"all" | "custom">("all");
  const [pageRange, setPageRange] = useState("");
  const [isDuplex, setIsDuplex] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setShopState("connection");
      return;
    }

    let active = true;
    void client
      .from("shops")
      .select("id, shop_name, area, bw_price, color_price, duplex_price")
      .eq("shop_code", shopCode)
      .eq("is_active", true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setShopError("We couldn’t reach this print counter. Please try again in a moment.");
          setShopState("error");
        } else if (!data) {
          setShopState("offline");
        } else {
          setShop(data as Shop);
          setShopState("ready");
        }
      });

    return () => {
      active = false;
    };
  }, [shopCode]);

  useEffect(() => {
    const expiresAt = Date.now() + SESSION_MILLISECONDS;
    const updateRemaining = () => setSecondsRemaining(getRemainingSeconds(expiresAt, Date.now()));
    updateRemaining();
    const intervalId = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const pageNumbers = useMemo(() => {
    if (!preparedFile) return [];
    if (rangeMode === "all") return Array.from({ length: preparedFile.totalPages }, (_, index) => index + 1);
    try {
      return parsePageRange(pageRange, preparedFile.totalPages);
    } catch {
      return [];
    }
  }, [pageRange, preparedFile, rangeMode]);

  const pageRangeError = useMemo(() => {
    if (!preparedFile || rangeMode === "all") return "";
    try {
      parsePageRange(pageRange, preparedFile.totalPages);
      return "";
    } catch (error) {
      return error instanceof Error ? error.message : "Check the page range.";
    }
  }, [pageRange, preparedFile, rangeMode]);

  const printablePages = pageNumbers.length;
  const totalPrice = shop
    ? calculatePrintPrice(printablePages, copies, isColor, isDuplex, shop)
    : 0;
  const isExpired = secondsRemaining === 0;
  const formattedTimer = `${Math.floor(secondsRemaining / 60).toString().padStart(2, "0")}:${(secondsRemaining % 60).toString().padStart(2, "0")}`;

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setSelectedFile(file);
    setPreparedFile(null);
    setFileError("");
    setIsPreparing(true);
    try {
      setPreparedFile(await preparePrintFile(file));
    } catch (error) {
      setSelectedFile(null);
      setFileError(error instanceof Error ? error.message : "We couldn’t prepare this file.");
    } finally {
      setIsPreparing(false);
    }
  }

  async function submitOrder() {
    if (!shop || !selectedFile || !preparedFile || isExpired || pageRangeError) return;
    const client = getSupabaseClient();
    if (!client) {
      setSubmitError("Connect the existing database in Project Settings to place an order.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    const safeName = makeSafePdfFileName(preparedFile.fileName);
    const uniquePath = `${shop.id}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
    const pdfBuffer = new ArrayBuffer(preparedFile.pdfBytes.byteLength);
    new Uint8Array(pdfBuffer).set(preparedFile.pdfBytes);
    const pdfBlob = new Blob([pdfBuffer], { type: "application/pdf" });

    try {
      const { error: uploadError } = await client.storage
        .from("print-files")
        .upload(uniquePath, pdfBlob, { contentType: "application/pdf", upsert: false });
      if (uploadError) throw new Error("Your file couldn’t be uploaded. Please try again.");

      const { data, error: insertError } = await client
        .from("print_jobs")
        .insert({
          shop_id: shop.id,
          file_path: uniquePath,
          file_name: selectedFile.name,
          total_pages: preparedFile.totalPages,
          page_range: rangeMode === "all" ? "All Pages" : pageRange.trim(),
          printable_pages: printablePages,
          is_color: isColor,
          is_duplex: isDuplex,
          copies,
          total_price: totalPrice,
          status: "pending",
        })
        .select("token_number")
        .single();

      if (insertError || !data) {
        await client.storage.from("print-files").remove([uniquePath]);
        throw new Error("Your order couldn’t be saved. Please try again.");
      }

      setReceipt({ tokenNumber: data.token_number, totalPrice });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "We couldn’t place your order.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (shopState === "loading") {
    return <StatusScreen icon={<LoaderCircle className="size-6 animate-spin" />} title="Finding your print counter…" />;
  }
  if (shopState === "offline") {
    return <StatusScreen icon={<Printer className="size-6" />} title="This print counter is currently offline." />;
  }
  if (shopState === "connection") {
    return (
      <StatusScreen
        icon={<AlertCircle className="size-6" />}
        title="Connect the existing database to take print orders."
        detail="Open Project Settings → General → External Supabase, then connect your existing project."
      />
    );
  }
  if (shopState === "error") {
    return <StatusScreen icon={<AlertCircle className="size-6" />} title={shopError || "We couldn’t reach this print counter."} />;
  }
  if (receipt) return <ReceiptScreen receipt={receipt} />;
  if (!shop) return null;

  return (
    <main className="min-h-screen bg-background px-4 pb-10 pt-5 text-foreground sm:px-6 sm:pt-8">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold tracking-wide">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Printer className="size-5" aria-hidden="true" />
            </span>
            CounterPrint
          </div>
          <div className={`flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-xs ${isExpired ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-border bg-card text-muted-foreground"}`}>
            <Clock3 className="size-3.5" aria-hidden="true" />
            <span aria-live="polite">{formattedTimer}</span>
          </div>
        </div>

        <section className="mb-6 rounded-lg border border-success/35 bg-success/10 px-4 py-3.5" aria-label="Selected print counter">
          <div className="flex items-start gap-3">
            <BadgeCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="break-words text-base font-bold text-foreground">Printing at: {shop.shop_name}, {shop.area}</h1>
            </div>
          </div>
        </section>

        {isExpired ? (
          <div className="mb-5 flex gap-3 rounded-lg border border-warning/40 bg-warning/15 p-4 text-sm text-foreground" role="alert">
            <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <p className="font-medium">Session expired. Please scan the shop&apos;s QR code again.</p>
          </div>
        ) : null}

        <section className="space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-sm font-bold">Your document</Label>
              <span className="font-mono text-[11px] text-muted-foreground">PDF · JPG · PNG</span>
            </div>
            <Input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
              className="sr-only"
              disabled={isExpired || isPreparing || isSubmitting}
              onChange={(event) => void handleFileChange(event.target.files?.[0])}
              aria-label="Choose a PDF, JPG, or PNG file"
            />
            <Button
              type="button"
              variant="outline"
              disabled={isExpired || isPreparing || isSubmitting}
              onClick={() => fileInputRef.current?.click()}
              className="h-auto min-h-24 w-full justify-start gap-4 border-dashed px-4 py-4 text-left"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                {isPreparing ? <LoaderCircle className="size-5 animate-spin" /> : preparedFile ? <FileCheck2 className="size-5" /> : <FileUp className="size-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">
                  {isPreparing ? "Preparing your file…" : selectedFile?.name ?? "Choose a file to print"}
                </span>
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  {preparedFile ? `${preparedFile.totalPages} ${preparedFile.totalPages === 1 ? "page" : "pages"} · Ready to print` : "PDF, JPG, JPEG, or PNG · up to 20 MB"}
                </span>
              </span>
            </Button>
            {fileError ? <p className="mt-2 text-sm font-medium text-destructive" role="alert">{fileError}</p> : null}
          </div>

          <section aria-label="Print type">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold">Print type</h2>
              <span className="text-xs text-muted-foreground">Per page</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <ChoiceButton selected={!isColor} onClick={() => setIsColor(false)} disabled={isExpired || isSubmitting}>
                <span className="size-3 rounded-full border-2 border-current" aria-hidden="true" />
                <span>B&amp;W</span>
                <span className="ml-auto font-mono text-xs opacity-70">₹{shop.bw_price}</span>
              </ChoiceButton>
              <ChoiceButton selected={isColor} onClick={() => setIsColor(true)} disabled={isExpired || isSubmitting}>
                <span className="flex size-3 overflow-hidden rounded-full" aria-hidden="true"><i className="w-1/2 bg-destructive" /><i className="w-1/2 bg-ring" /></span>
                <span>Color</span>
                <span className="ml-auto font-mono text-xs opacity-70">₹{shop.color_price}</span>
              </ChoiceButton>
            </div>
          </section>

          <div className="flex items-center justify-between border-y border-border py-4">
            <div>
              <p className="text-sm font-bold">Copies</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Same settings for each copy</p>
            </div>
            <div className="flex items-center gap-3">
              <Button type="button" variant="outline" size="icon" aria-label="Remove one copy" disabled={copies <= 1 || isExpired || isSubmitting} onClick={() => setCopies((count) => Math.max(1, count - 1))}>
                <Minus />
              </Button>
              <span className="min-w-5 text-center font-mono text-base font-bold tabular-nums" aria-live="polite">{copies}</span>
              <Button type="button" variant="outline" size="icon" aria-label="Add one copy" disabled={isExpired || isSubmitting} onClick={() => setCopies((count) => count + 1)}>
                <Plus />
              </Button>
            </div>
          </div>

          <Collapsible open={customSettingsOpen} onOpenChange={setCustomSettingsOpen}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="w-full justify-between px-1 text-sm font-semibold">
                <span className="flex items-center gap-2"><Settings2 className="size-4" /> Custom settings</span>
                <ChevronDown className={`size-4 transition-transform ${customSettingsOpen ? "rotate-180" : ""}`} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pb-2 pt-3">
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Pages</p>
                <div className="grid grid-cols-2 gap-2">
                  <ChoiceButton selected={rangeMode === "all"} onClick={() => setRangeMode("all")} disabled={isExpired || isSubmitting}>All pages</ChoiceButton>
                  <ChoiceButton selected={rangeMode === "custom"} onClick={() => setRangeMode("custom")} disabled={isExpired || isSubmitting}>Custom range</ChoiceButton>
                </div>
                {rangeMode === "custom" ? (
                  <div className="mt-3">
                    <Label htmlFor="page-range" className="text-xs text-muted-foreground">Page range, e.g. 1-3, 5</Label>
                    <Input
                      id="page-range"
                      value={pageRange}
                      onChange={(event) => setPageRange(event.target.value)}
                      placeholder="1-3, 5"
                      className="mt-1.5"
                      disabled={isExpired || isSubmitting || !preparedFile}
                      aria-invalid={Boolean(pageRangeError)}
                    />
                    {pageRangeError ? <p className="mt-1.5 text-xs text-destructive" role="alert">{pageRangeError}</p> : null}
                  </div>
                ) : null}
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Print sides</p>
                <div className="grid grid-cols-2 gap-2">
                  <ChoiceButton selected={!isDuplex} onClick={() => setIsDuplex(false)} disabled={isExpired || isSubmitting}>Single-sided</ChoiceButton>
                  <ChoiceButton selected={isDuplex} onClick={() => setIsDuplex(true)} disabled={isExpired || isSubmitting}>
                    <span>Double-sided</span><Badge variant="secondary" className="ml-auto">Duplex</Badge>
                  </ChoiceButton>
                </div>
                {!isColor && isDuplex ? <p className="mt-2 text-xs text-muted-foreground">B&amp;W duplex rate: ₹{shop.duplex_price} per page</p> : null}
              </div>
            </CollapsibleContent>
          </Collapsible>

          <section className="rounded-lg border border-border bg-card p-4" aria-label="Order price">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{printablePages} {printablePages === 1 ? "page" : "pages"} × {copies} {copies === 1 ? "copy" : "copies"}</span>
              <span className="font-mono">₹{totalPrice.toFixed(2)}</span>
            </div>
            <div className="mt-3 flex items-end justify-between border-t border-border pt-3">
              <span className="text-sm font-bold text-foreground">Total</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-foreground">₹{totalPrice.toFixed(2)}</span>
            </div>
          </section>

          {submitError ? <p className="rounded-md bg-destructive/10 px-3 py-2.5 text-sm text-destructive" role="alert">{submitError}</p> : null}
          <Button
            type="button"
            size="lg"
            className="h-12 w-full text-sm font-bold"
            disabled={isExpired || !preparedFile || printablePages < 1 || Boolean(pageRangeError) || isPreparing || isSubmitting}
            onClick={() => void submitOrder()}
          >
            {isSubmitting ? <LoaderCircle className="size-4 animate-spin" /> : <Printer className="size-4" />}
            {isSubmitting ? "Placing order…" : "Place print order"}
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5" aria-hidden="true" /> Your document is sent securely to the counter.
          </p>
        </section>
      </div>
    </main>
  );
}

function ChoiceButton({
  selected,
  onClick,
  disabled,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={selected ? "default" : "outline"}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className="h-11 min-w-0 justify-start px-3 text-sm"
    >
      {children}
    </Button>
  );
}

function StatusScreen({ icon, title, detail }: { icon: ReactNode; title: string; detail?: string }) {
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

function ReceiptScreen({ receipt }: { receipt: Receipt }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-8 text-foreground">
      <section className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/15 text-success"><BadgeCheck className="size-7" /></span>
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-success">Order received</p>
        <h1 className="mt-2 text-2xl font-bold">Your print is in the queue</h1>
        <div className="my-6 rounded-lg bg-muted px-4 py-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Token number</p>
          <p className="mt-1 font-mono text-5xl font-bold tabular-nums">#{receipt.tokenNumber}</p>
        </div>
        <div className="flex items-center justify-between border-b border-border pb-4 text-sm">
          <span className="text-muted-foreground">Total amount</span>
          <span className="font-mono text-lg font-bold">₹{receipt.totalPrice.toFixed(2)}</span>
        </div>
        <p className="mt-5 text-sm leading-6 text-muted-foreground">Collect your print at the counter and pay via Cash or Shop UPI QR.</p>
      </section>
    </main>
  );
}