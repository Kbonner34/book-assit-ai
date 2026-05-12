import { AppLayout } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { useCreateBook } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  Link2,
  ImagePlus,
  Zap,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CheckCircle2,
  ChevronDown,
  Upload,
  Rocket,
  PartyPopper,
  BookOpen,
  Leaf,
  BookMarked,
  Cross,
  X,
} from "lucide-react";
import { useState, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";

const bookSchema = z.object({
  title: z.string().min(1, "Book title is required"),
  authorName: z.string().min(1, "Author name is required"),
  blurb: z.string().optional(),
  description: z.string().optional(),
  genre: z.string().optional(),
  targetAudience: z.string().optional(),
  tone: z.string().optional(),
  keywords: z.string().optional(),
  amazonLink: z.string().optional(),
  launchDate: z.string().optional(),
  coverImageUrl: z.string().optional(),
  campaignPhase: z.string().optional(),
  contentMode: z.string().optional(),
});

type BookFormValues = z.infer<typeof bookSchema>;
type Step = "phase" | "import-mode" | "url-entry" | "cover-upload" | "form";

// ── Placeholder import function ───────────────────────────────────────────────
async function importPublishedBookFromUrl(url: string): Promise<{
  data: Partial<BookFormValues>;
  found: string[];
  missing: string[];
}> {
  await new Promise(r => setTimeout(r, 1500));
  const lower = url.toLowerCase();
  const isAmazon = lower.includes("amazon.com") || lower.includes("amzn");
  const isBN = lower.includes("barnesandnoble.com");
  const isKDP = lower.includes("kdp.");
  const isShopify = lower.includes("myshopify.com");
  const isWix = lower.includes("wix.com") || lower.includes("wixsite.com");
  const asinMatch = url.match(/\/dp\/([A-Z0-9]{10})/i);
  const asin = asinMatch?.[1];

  if (isAmazon || isKDP) {
    return {
      data: { amazonLink: url, genre: "Christian Living" },
      found: ["Purchase link", "Store type detected"],
      missing: ["Title", "Author name", "Description", "Cover image"],
    };
  }
  if (isBN) {
    return {
      data: { amazonLink: url },
      found: ["Purchase link"],
      missing: ["Title", "Author name", "Description", "Cover image"],
    };
  }
  if (isShopify || isWix) {
    return {
      data: { amazonLink: url },
      found: ["Store link"],
      missing: ["Title", "Author name", "Description", "Cover image"],
    };
  }
  return {
    data: { amazonLink: url },
    found: ["Link saved"],
    missing: ["Title", "Author name", "Description", "Cover image"],
  };
}

// ── Cover upload ──────────────────────────────────────────────────────────────
async function uploadCoverImage(file: File): Promise<string | null> {
  try {
    const metaRes = await fetch("/api/storage/uploads/request-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size }),
    });
    if (!metaRes.ok) return null;
    const meta = await metaRes.json() as Record<string, unknown>;
    const uploadUrl = (meta.url ?? meta.uploadURL) as string | undefined;
    const objectPath = (meta.key ?? meta.objectPath) as string | undefined;
    if (uploadUrl) {
      await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    }
    if (objectPath) return `/api/storage/objects/${objectPath.replace(/^\/objects\//, "")}`;
    return null;
  } catch { return null; }
}

// ── Main component ────────────────────────────────────────────────────────────
export default function NewBook() {
  const [, setLocation] = useLocation();
  const createBook = useCreateBook();

  const [step, setStep] = useState<Step>("phase");
  const [phase, setPhase] = useState<string>("");
  const [contentMode, setContentMode] = useState<string>("");
  const [urlInput, setUrlInput] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ found: string[]; missing: string[] } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<BookFormValues>({
    resolver: zodResolver(bookSchema),
    defaultValues: { title: "", authorName: "", blurb: "", description: "", genre: "", targetAudience: "", tone: "", keywords: "", amazonLink: "", launchDate: "", coverImageUrl: "", campaignPhase: "", contentMode: "" },
  });

  const handlePhaseSelect = (selectedPhase: string, selectedMode: string) => {
    setPhase(selectedPhase);
    setContentMode(selectedMode);
    form.setValue("campaignPhase", selectedPhase);
    form.setValue("contentMode", selectedMode);
    const preferImport = selectedPhase === "published" || selectedPhase === "evergreen";
    setStep(preferImport ? "import-mode" : "import-mode");
  };

  const handleImport = async () => {
    if (!urlInput.trim()) return;
    setIsImporting(true);
    try {
      const result = await importPublishedBookFromUrl(urlInput.trim());
      form.reset({ ...form.getValues(), ...result.data });
      setImportResult(result);
      setStep("form");
    } catch {
      toast.error("Could not read that URL. Please fill in the details manually.");
      setStep("form");
    } finally {
      setIsImporting(false);
    }
  };

  const handleCoverFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Please select an image file."); return; }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleCoverFile(f);
  }, [handleCoverFile]);

  const removeCover = () => {
    setCoverFile(null);
    setCoverPreview("");
    form.setValue("coverImageUrl", "");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onSubmit = async (values: BookFormValues) => {
    setIsUploading(true);
    try {
      let finalCoverUrl = values.coverImageUrl || "";
      if (coverFile && !finalCoverUrl) {
        const uploaded = await uploadCoverImage(coverFile);
        if (uploaded) finalCoverUrl = uploaded;
        else toast.error("Cover upload failed — your book was saved without it.");
      }
      const clean = Object.fromEntries(
        Object.entries({ ...values, coverImageUrl: finalCoverUrl, campaignPhase: phase || undefined, contentMode: contentMode || undefined }).filter(([, v]) => v !== "" && v !== undefined)
      ) as BookFormValues;
      createBook.mutate({ data: clean }, {
        onSuccess: book => { toast.success("Book project created!"); setLocation(`/books/${book.id}`); },
        onError: () => toast.error("Something went wrong. Please try again."),
      });
    } finally { setIsUploading(false); }
  };

  const isBusy = isUploading || createBook.isPending;
  const importedCoverUrl = form.watch("coverImageUrl");

  // ── STEP: Phase + Mode ──────────────────────────────────────────────────────
  if (step === "phase") {
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-3xl space-y-10">
            <div className="text-center space-y-3">
              <Link href="/books">
                <Button variant="ghost" size="sm" className="mb-2 text-muted-foreground">
                  <ArrowLeft className="w-4 h-4 mr-1" /> Back to My Books
                </Button>
              </Link>
              <h1 className="text-4xl md:text-5xl font-serif font-bold">Let's add your book</h1>
              <p className="text-lg text-muted-foreground max-w-md mx-auto">
                Answer two quick questions and we'll customize your project setup.
              </p>
            </div>

            {/* Q1: Campaign Phase */}
            <div className="space-y-4">
              <div className="text-center">
                <h2 className="text-base font-semibold uppercase tracking-wide text-muted-foreground">
                  Where is your book right now?
                </h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { value: "pre_launch", label: "Pre-Launch", sub: "Not published yet", Icon: Rocket, color: "bg-blue-50 border-blue-200 text-blue-700 hover:border-blue-400" },
                  { value: "launch_week", label: "Launch Week", sub: "Just launched!", Icon: PartyPopper, color: "bg-rose-50 border-rose-200 text-rose-700 hover:border-rose-400" },
                  { value: "published", label: "Already Published", sub: "Out in the world", Icon: BookOpen, color: "bg-emerald-50 border-emerald-200 text-emerald-700 hover:border-emerald-400" },
                  { value: "evergreen", label: "Evergreen Promo", sub: "Ongoing marketing", Icon: Leaf, color: "bg-amber-50 border-amber-200 text-amber-700 hover:border-amber-400" },
                ].map(({ value, label, sub, Icon, color }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPhase(value)}
                    className={cn(
                      "group text-left p-4 rounded-xl border-2 transition-all",
                      color,
                      phase === value ? "ring-2 ring-offset-2 ring-primary shadow-sm scale-[1.02]" : ""
                    )}
                  >
                    <Icon className="w-5 h-5 mb-2" />
                    <p className="font-semibold text-sm leading-tight">{label}</p>
                    <p className="text-xs opacity-70 mt-0.5">{sub}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Q2: Content Mode */}
            <div className="space-y-4">
              <div className="text-center">
                <h2 className="text-base font-semibold uppercase tracking-wide text-muted-foreground">
                  What kind of content do you want to create?
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    value: "general",
                    label: "General Author",
                    Icon: BookMarked,
                    color: "bg-violet-50 border-violet-200 hover:border-violet-400",
                    iconColor: "text-violet-600",
                    features: ["Blog posts & newsletters", "Quote graphics", "Storytelling posts", "Reader engagement", "Evergreen promotion"],
                  },
                  {
                    value: "faith_based",
                    label: "Faith-Based / Devotional",
                    Icon: Cross,
                    color: "bg-sky-50 border-sky-200 hover:border-sky-400",
                    iconColor: "text-sky-600",
                    features: ["Devotional series", "Scripture references", "Prayer sections", "Ministry-focused captions", "Reflection questions"],
                  },
                ].map(({ value, label, Icon, color, iconColor, features }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setContentMode(value)}
                    className={cn(
                      "group text-left p-5 rounded-xl border-2 transition-all space-y-3",
                      color,
                      contentMode === value ? "ring-2 ring-offset-2 ring-primary shadow-sm" : ""
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className={cn("w-5 h-5", iconColor)} />
                      <span className="font-semibold">{label}</span>
                      {contentMode === value && <CheckCircle2 className="w-4 h-4 text-primary ml-auto" />}
                    </div>
                    <ul className="space-y-1">
                      {features.map(f => (
                        <li key={f} className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <span className="w-1 h-1 bg-muted-foreground rounded-full shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-center pt-2">
              <Button
                size="lg"
                className="px-12 h-12 text-base"
                disabled={!phase || !contentMode}
                onClick={() => {
                  form.setValue("campaignPhase", phase);
                  form.setValue("contentMode", contentMode);
                  setStep("import-mode");
                }}
              >
                Continue <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              Don't worry — you can change these settings anytime.
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ── STEP: Import mode choice ─────────────────────────────────────────────────
  if (step === "import-mode") {
    const isPublished = phase === "published" || phase === "evergreen";
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-3xl space-y-8">
            <div>
              <BackButton onClick={() => setStep("phase")} />
              <div className="mt-6 text-center space-y-2">
                <h1 className="text-3xl md:text-4xl font-serif font-bold">How do you want to add your book?</h1>
                {isPublished && (
                  <p className="text-muted-foreground">
                    Since your book is already published, you can import details from your store listing.
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {isPublished && (
                <ModeCard
                  icon={<Link2 className="w-7 h-7" />}
                  iconColor="bg-blue-100 text-blue-600"
                  title="Import from Store"
                  description="Paste your Amazon, Barnes & Noble, KDP, Shopify, or Wix link to auto-fill your project."
                  badge="Recommended"
                  badgeColor="bg-blue-100 text-blue-700"
                  onClick={() => setStep("url-entry")}
                />
              )}
              {!isPublished && (
                <ModeCard
                  icon={<Link2 className="w-7 h-7" />}
                  iconColor="bg-blue-100 text-blue-600"
                  title="Import from URL"
                  description="Have a pre-order link or website? Paste it to auto-fill what's available."
                  onClick={() => setStep("url-entry")}
                />
              )}
              <ModeCard
                icon={<ImagePlus className="w-7 h-7" />}
                iconColor="bg-violet-100 text-violet-600"
                title="Upload Book Cover"
                description="Start by uploading your cover from your phone, tablet, or computer."
                onClick={() => setStep("cover-upload")}
              />
              <ModeCard
                icon={<Zap className="w-7 h-7" />}
                iconColor="bg-amber-100 text-amber-600"
                title="Quick Start"
                description="Jump in with just your book title and name. Perfect for early-stage projects."
                badge="Simplest"
                badgeColor="bg-amber-100 text-amber-700"
                onClick={() => setStep("form")}
              />
            </div>

            <p className="text-center text-sm text-muted-foreground">
              You can always fill in more details later — nothing is locked in.
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ── STEP: URL entry ──────────────────────────────────────────────────────────
  if (step === "url-entry") {
    const isPublished = phase === "published" || phase === "evergreen";
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-xl space-y-8">
            <BackButton onClick={() => setStep("import-mode")} />
            <div className="space-y-2">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
                <Link2 className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-serif font-bold">
                {isPublished ? "Paste your book's store link" : "Paste your book link"}
              </h2>
              <p className="text-muted-foreground">
                {isPublished
                  ? "We'll try to auto-fill your project from your Amazon, Barnes & Noble, KDP, Shopify, or Wix listing."
                  : "Have a pre-order or website link? We'll pull in what we can and you fill in the rest."}
              </p>
            </div>

            {isPublished && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
                <p className="font-medium mb-1">What we'll try to retrieve:</p>
                <ul className="space-y-0.5 text-green-700">
                  {["Title & author", "Book description", "Purchase link", "Categories", "Publication info"].map(i => (
                    <li key={i} className="flex items-center gap-2"><CheckCircle2 className="w-3 h-3" />{i}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3">
              <Input
                placeholder="https://amazon.com/dp/..."
                value={urlInput}
                onChange={e => setUrlInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleImport()}
                className="h-12 text-base"
                autoFocus
              />
              <Button className="w-full h-12 text-base" onClick={handleImport} disabled={!urlInput.trim() || isImporting}>
                {isImporting ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Fetching your book info…</>
                ) : (
                  <><ArrowRight className="w-4 h-4 mr-2" />Import Book Details</>
                )}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Can't find the link?{" "}
                <button className="underline text-foreground" onClick={() => setStep("form")}>
                  Enter details manually
                </button>
              </p>
            </div>

            <div className="pt-2">
              <p className="text-xs text-muted-foreground mb-3 font-medium uppercase tracking-wide">Supported links</p>
              <div className="flex flex-wrap gap-2">
                {["Amazon", "Barnes & Noble", "KDP", "Shopify", "Wix Store", "Other URLs"].map(s => (
                  <span key={s} className="text-xs px-3 py-1 bg-muted rounded-full text-muted-foreground">{s}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ── STEP: Cover Upload ───────────────────────────────────────────────────────
  if (step === "cover-upload") {
    // Branch A: imported cover URL found — let user accept or replace it
    if (importedCoverUrl && !coverFile) {
      return (
        <AppLayout>
          <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
            <div className="w-full max-w-xl space-y-8">
              <BackButton onClick={() => setStep("import-mode")} />
              <div className="space-y-2">
                <div className="w-12 h-12 bg-green-100 text-green-600 rounded-2xl flex items-center justify-center mb-4">
                  <ImagePlus className="w-6 h-6" />
                </div>
                <h2 className="text-3xl font-serif font-bold">Cover image found</h2>
                <p className="text-muted-foreground">
                  We found a cover image from your book listing. You can use it or upload your own.
                </p>
              </div>
              <div className="flex items-start gap-6 p-5 bg-muted/30 rounded-2xl border">
                <img
                  src={importedCoverUrl}
                  alt="Imported book cover"
                  className="w-28 rounded-xl object-cover aspect-[3/4] border shadow-sm shrink-0"
                  onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
                <div className="space-y-3 flex-1 pt-1">
                  <div>
                    <p className="text-sm font-semibold">Imported from your book listing</p>
                    <p className="text-xs text-muted-foreground mt-0.5">This will appear as your book cover throughout the platform.</p>
                  </div>
                  <Button className="w-full" onClick={() => setStep("form")}>
                    <CheckCircle2 className="w-4 h-4 mr-2" /> Use Imported Cover
                  </Button>
                  <Button variant="outline" className="w-full" onClick={() => {
                    form.setValue("coverImageUrl", "");
                    fileInputRef.current?.click();
                  }}>
                    <Upload className="w-4 h-4 mr-2" /> Upload Different Cover
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </AppLayout>
      );
    }

    // Branch B: no imported cover — show upload area
    if (coverFile) return null;
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-xl space-y-8">
            <BackButton onClick={() => setStep("import-mode")} />
            <div className="space-y-2">
              <div className="w-12 h-12 bg-violet-100 text-violet-600 rounded-2xl flex items-center justify-center mb-4">
                <ImagePlus className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-serif font-bold">Upload your cover</h2>
              <p className="text-muted-foreground">
                Your cover is the first thing readers see. Upload it now and it'll appear throughout the platform.
              </p>
            </div>
            <div
              className={cn(
                "border-2 border-dashed rounded-2xl p-12 text-center transition-colors cursor-pointer",
                isDragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"
              )}
              onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 bg-muted rounded-xl flex items-center justify-center">
                  <Upload className="w-7 h-7 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium">{isDragging ? "Drop it here!" : "Click to upload or drag & drop"}</p>
                  <p className="text-sm text-muted-foreground mt-1">JPG, PNG, WebP — from any device</p>
                </div>
              </div>
            </div>
            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={e => { const f = e.target.files?.[0]; if (f) { handleCoverFile(f); setStep("form"); } }} />
            <p className="text-center text-sm text-muted-foreground">
              No cover yet?{" "}
              <button className="underline text-foreground" onClick={() => setStep("form")}>Skip for now</button>
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ── STEP: Form ───────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <div className="min-h-full flex flex-col items-center p-6 md:p-8 pb-16">
        <div className="w-full max-w-2xl space-y-8">
          <div className="pt-2">
            <BackButton onClick={() => {
              setImportResult(null);
              if (coverFile) { setCoverFile(null); setCoverPreview(""); }
              setStep("import-mode");
            }} />
          </div>

          {/* Phase + mode badges */}
          <div className="flex flex-wrap gap-2">
            {phase && (
              <span className="text-xs px-3 py-1 bg-primary/10 text-primary rounded-full font-medium capitalize">
                {phase.replace("_", " ")}
              </span>
            )}
            {contentMode && (
              <span className="text-xs px-3 py-1 bg-muted text-muted-foreground rounded-full capitalize">
                {contentMode === "faith_based" ? "Faith-Based" : "General Author"}
              </span>
            )}
          </div>

          {/* Import result banner */}
          {importResult && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-green-900">Here's what we found. Review and edit anything below.</p>
                  <p className="text-sm text-green-800"><span className="font-medium">Found:</span> {importResult.found.join(", ")}</p>
                  {importResult.missing.length > 0 && (
                    <p className="text-sm text-green-700"><span className="font-medium">Still needed:</span> {importResult.missing.join(", ")}</p>
                  )}
                  <p className="text-xs text-green-600 italic">We couldn't retrieve everything automatically — add what you know and update it later.</p>
                </div>
              </div>
            </div>
          )}

          <div>
            <h1 className="text-3xl font-serif font-bold text-foreground">
              {importResult ? "Review your book details" : "Tell us about your book"}
            </h1>
            <p className="text-muted-foreground mt-1">
              {importResult ? "Everything except title and name is optional — you can update it all later." : "Just the essentials for now. You can add more details anytime."}
            </p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

              {/* Cover preview */}
              {coverFile && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Book Cover</label>
                  {coverPreview ? (
                    <div className="flex items-start gap-4">
                      <div className="w-24 h-36 rounded-lg overflow-hidden border shadow-sm shrink-0">
                        <img src={coverPreview} alt="Cover preview" className="w-full h-full object-cover" />
                      </div>
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">{coverFile?.name}</p>
                        <p className="text-xs text-green-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Ready to upload</p>
                        <Button type="button" variant="outline" size="sm" onClick={removeCover}>
                          <X className="w-3 h-3 mr-1" />Remove
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer hover:border-primary/50" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="w-5 h-5 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">Click to select a cover image</p>
                    </div>
                  )}
                  <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={e => { const f = e.target.files?.[0]; if (f) handleCoverFile(f); }} />
                </div>
              )}

              {/* Required fields */}
              <div className="space-y-4">
                <FormField control={form.control} name="title" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-base font-medium">Book Title <span className="text-destructive">*</span></FormLabel>
                    <FormControl><Input placeholder="e.g., Walking in Purpose" className="h-12 text-base" autoFocus {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="authorName" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-base font-medium">Author Name <span className="text-destructive">*</span></FormLabel>
                    <FormControl><Input placeholder="e.g., Jane Smith" className="h-12 text-base" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="blurb" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Short Blurb <span className="text-muted-foreground font-normal text-xs">optional</span></FormLabel>
                    <FormControl><Textarea placeholder="A 1–3 sentence hook. What makes this book special? Who is it for?" className="h-24 resize-none" {...field} /></FormControl>
                  </FormItem>
                )} />
              </div>

              {/* Advanced toggle */}
              <div>
                <button
                  type="button"
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-full py-2 border-t border-border pt-4"
                  onClick={() => setShowAdvanced(v => !v)}
                >
                  <ChevronDown className={cn("w-4 h-4 transition-transform", showAdvanced && "rotate-180")} />
                  {showAdvanced ? "Hide" : "Add more details"} — genre, audience, keywords, purchase link
                </button>
                {showAdvanced && (
                  <div className="space-y-4 mt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField control={form.control} name="genre" render={({ field }) => (
                        <FormItem><FormLabel>Genre</FormLabel><FormControl><Input placeholder="Christian Living, Self-Help…" {...field} /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="targetAudience" render={({ field }) => (
                        <FormItem><FormLabel>Target Audience</FormLabel><FormControl><Input placeholder="Women in ministry, entrepreneurs…" {...field} /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="tone" render={({ field }) => (
                        <FormItem><FormLabel>Tone / Voice</FormLabel><FormControl><Input placeholder="Inspirational, Conversational…" {...field} /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="launchDate" render={({ field }) => (
                        <FormItem><FormLabel>Launch Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>
                      )} />
                    </div>
                    <FormField control={form.control} name="description" render={({ field }) => (
                      <FormItem><FormLabel>Full Description</FormLabel><FormControl><Textarea placeholder="Your Amazon-style book description. More detail = better AI content." className="h-28 resize-none" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="keywords" render={({ field }) => (
                      <FormItem><FormLabel>Keywords</FormLabel><FormControl><Input placeholder="faith, purpose, healing, christian women, devotional" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="amazonLink" render={({ field }) => (
                      <FormItem><FormLabel>Purchase Link</FormLabel><FormControl><Input placeholder="https://amazon.com/dp/…" {...field} /></FormControl></FormItem>
                    )} />
                    {!coverFile && (
                      <FormField control={form.control} name="coverImageUrl" render={({ field }) => (
                        <FormItem><FormLabel>Cover Image URL</FormLabel><FormControl><Input placeholder="https://…" {...field} /></FormControl></FormItem>
                      )} />
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 space-y-3 border-t border-border">
                <Button type="submit" disabled={isBusy} className="w-full h-12 text-base">
                  {isBusy ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating your project…</>
                  ) : (
                    <>Create Book Project <ArrowRight className="w-4 h-4 ml-2" /></>
                  )}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  You can update every detail later — even your cover and content mode.
                </p>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </AppLayout>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function ModeCard({ icon, iconColor, title, description, badge, badgeColor, onClick }: {
  icon: React.ReactNode; iconColor: string; title: string; description: string;
  badge?: string; badgeColor?: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group text-left p-6 rounded-2xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-150 flex flex-col gap-4 w-full"
    >
      <div className="flex items-start justify-between">
        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", iconColor)}>{icon}</div>
        {badge && <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full", badgeColor)}>{badge}</span>}
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold text-foreground text-lg group-hover:text-primary transition-colors">{title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center text-sm text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity">
        Choose this <ArrowRight className="w-3.5 h-3.5 ml-1" />
      </div>
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
      <ArrowLeft className="w-4 h-4" /> Back
    </button>
  );
}
