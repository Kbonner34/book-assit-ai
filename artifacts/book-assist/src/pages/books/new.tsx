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
});

type BookFormValues = z.infer<typeof bookSchema>;
type Mode = "select" | "url-import" | "cover-upload" | "quick-start";

// ---------- placeholder import function ----------
async function importBookFromUrl(url: string): Promise<{
  data: Partial<BookFormValues>;
  found: string[];
  missing: string[];
  coverPreviewUrl?: string;
}> {
  await new Promise((r) => setTimeout(r, 1400));

  const lower = url.toLowerCase();
  const isAmazon =
    lower.includes("amazon.com") ||
    lower.includes("amzn.to") ||
    lower.includes("amzn.com");
  const isBN = lower.includes("barnesandnoble.com");
  const isKDP = lower.includes("kdp.amazon") || lower.includes("kdp.");
  const isShopify = lower.includes("myshopify.com");
  const isWix = lower.includes("wix.com") || lower.includes("wixsite.com");

  const asinMatch = url.match(/\/dp\/([A-Z0-9]{10})/i);
  const asin = asinMatch?.[1];

  if (isAmazon || isKDP) {
    return {
      data: {
        amazonLink: url,
        genre: "Christian Living",
        ...(asin
          ? { description: `Amazon listing detected (ASIN: ${asin}). Please add your book title and details.` }
          : {}),
      },
      found: ["Purchase link"],
      missing: ["Title", "Author name", "Description", "Cover image"],
      coverPreviewUrl: undefined,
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
    found: ["Purchase link"],
    missing: ["Title", "Author name", "Description", "Cover image"],
  };
}

// ---------- cover image upload helper ----------
async function uploadCoverImage(file: File): Promise<string | null> {
  try {
    const metaRes = await fetch("/api/storage/uploads/request-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type,
        size: file.size,
      }),
    });
    if (!metaRes.ok) return null;
    const meta = await metaRes.json() as Record<string, unknown>;

    // handle both possible field names from the backend
    const uploadUrl = (meta.url ?? meta.uploadURL) as string | undefined;
    const objectPath = (meta.key ?? meta.objectPath) as string | undefined;

    if (uploadUrl) {
      await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
    }

    if (objectPath) {
      return `/api/storage/objects/${objectPath.replace(/^\/objects\//, "")}`;
    }
    return null;
  } catch {
    return null;
  }
}

// ---------- main component ----------
export default function NewBook() {
  const [, setLocation] = useLocation();
  const createBook = useCreateBook();

  const [mode, setMode] = useState<Mode>("select");
  const [urlInput, setUrlInput] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    found: string[];
    missing: string[];
  } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<BookFormValues>({
    resolver: zodResolver(bookSchema),
    defaultValues: {
      title: "",
      authorName: "",
      blurb: "",
      description: "",
      genre: "",
      targetAudience: "",
      tone: "",
      keywords: "",
      amazonLink: "",
      launchDate: "",
      coverImageUrl: "",
    },
  });

  // ---- URL import ----
  const handleImport = async () => {
    if (!urlInput.trim()) return;
    setIsImporting(true);
    try {
      const result = await importBookFromUrl(urlInput.trim());
      form.reset({ ...form.getValues(), ...result.data });
      setImportResult({ found: result.found, missing: result.missing });
      setMode("url-import");
    } catch {
      toast.error("Could not read that URL. Please fill in the details manually.");
      setMode("url-import");
    } finally {
      setIsImporting(false);
    }
  };

  // ---- cover upload ----
  const handleCoverFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file.");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleCoverFile(file);
    },
    [handleCoverFile]
  );

  const removeCover = () => {
    setCoverFile(null);
    setCoverPreview("");
    form.setValue("coverImageUrl", "");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ---- form submit ----
  const onSubmit = async (values: BookFormValues) => {
    setIsUploading(true);
    try {
      let finalCoverUrl = values.coverImageUrl || "";

      // Upload cover file if one was selected
      if (coverFile && !finalCoverUrl) {
        const uploaded = await uploadCoverImage(coverFile);
        if (uploaded) {
          finalCoverUrl = uploaded;
        } else {
          toast.error("Cover upload failed — your book was saved without it. You can add a cover URL later.");
        }
      }

      const clean = Object.fromEntries(
        Object.entries({ ...values, coverImageUrl: finalCoverUrl }).filter(
          ([, v]) => v !== ""
        )
      ) as BookFormValues;

      createBook.mutate(
        { data: clean },
        {
          onSuccess: (book) => {
            toast.success("Book project created! Let's build your content.");
            setLocation(`/books/${book.id}`);
          },
          onError: () => {
            toast.error("Something went wrong. Please try again.");
          },
        }
      );
    } finally {
      setIsUploading(false);
    }
  };

  const isBusy = isUploading || createBook.isPending;

  // ============================
  // SCREEN: Mode Selection
  // ============================
  if (mode === "select") {
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-3xl space-y-8">
            {/* Header */}
            <div className="text-center space-y-3">
              <Link href="/books">
                <Button variant="ghost" size="sm" className="mb-2 text-muted-foreground">
                  <ArrowLeft className="w-4 h-4 mr-1" /> Back to My Books
                </Button>
              </Link>
              <h1 className="text-4xl md:text-5xl font-serif font-bold text-foreground">
                Let's add your book
              </h1>
              <p className="text-lg text-muted-foreground max-w-md mx-auto">
                Don't worry if you don't have everything yet —{" "}
                <span className="text-foreground font-medium">
                  you can update your details anytime.
                </span>
              </p>
            </div>

            {/* 3 Mode Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              {/* URL Import */}
              <ModeCard
                icon={<Link2 className="w-7 h-7" />}
                iconColor="bg-blue-100 text-blue-600"
                title="Import from URL"
                description="Paste your Amazon, Barnes & Noble, or store link to auto-fill your project."
                badge="Fastest"
                badgeColor="bg-blue-100 text-blue-700"
                onClick={() => setMode("url-import")}
              />

              {/* Cover Upload */}
              <ModeCard
                icon={<ImagePlus className="w-7 h-7" />}
                iconColor="bg-violet-100 text-violet-600"
                title="Upload Book Cover"
                description="Start by uploading your cover from your phone, tablet, or computer. We'll do the rest."
                onClick={() => setMode("cover-upload")}
              />

              {/* Quick Start */}
              <ModeCard
                icon={<Zap className="w-7 h-7" />}
                iconColor="bg-amber-100 text-amber-600"
                title="Quick Start"
                description="Jump in with just your book title and name. Perfect for early-stage projects."
                badge="Simplest"
                badgeColor="bg-amber-100 text-amber-700"
                onClick={() => setMode("quick-start")}
              />
            </div>

            <p className="text-center text-sm text-muted-foreground">
              All paths lead to the same place — you can fill in more later.
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ============================
  // SCREEN: URL Import
  // ============================
  if (mode === "url-import" && !importResult) {
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-xl space-y-8">
            <BackButton onClick={() => setMode("select")} />
            <div className="space-y-2">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
                <Link2 className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-serif font-bold">Paste your book link</h2>
              <p className="text-muted-foreground">
                We'll try to auto-fill your project from Amazon, Barnes & Noble,
                KDP, Shopify, or Wix links.
              </p>
            </div>

            <div className="space-y-3">
              <Input
                placeholder="https://amazon.com/dp/..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleImport()}
                className="h-12 text-base"
                autoFocus
              />
              <Button
                className="w-full h-12 text-base"
                onClick={handleImport}
                disabled={!urlInput.trim() || isImporting}
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Fetching your book info…
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4 mr-2" />
                    Import Book
                  </>
                )}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Can't find the link?{" "}
                <button
                  className="underline text-foreground"
                  onClick={() => setMode("quick-start")}
                >
                  Enter details manually instead
                </button>
              </p>
            </div>

            {/* Supported sites */}
            <div className="pt-2">
              <p className="text-xs text-muted-foreground mb-3 font-medium uppercase tracking-wide">
                Supported links
              </p>
              <div className="flex flex-wrap gap-2">
                {["Amazon", "Barnes & Noble", "KDP", "Shopify", "Wix Store"].map(
                  (s) => (
                    <span
                      key={s}
                      className="text-xs px-3 py-1 bg-muted rounded-full text-muted-foreground"
                    >
                      {s}
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ============================
  // SCREEN: Cover Upload
  // ============================
  if (mode === "cover-upload" && !coverFile) {
    return (
      <AppLayout>
        <div className="min-h-full flex flex-col items-center justify-center p-6 md:p-12">
          <div className="w-full max-w-xl space-y-8">
            <BackButton onClick={() => setMode("select")} />
            <div className="space-y-2">
              <div className="w-12 h-12 bg-violet-100 text-violet-600 rounded-2xl flex items-center justify-center mb-4">
                <ImagePlus className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-serif font-bold">Upload your cover</h2>
              <p className="text-muted-foreground">
                Your cover is the first thing readers see. Upload it now and we'll
                use it throughout the platform.
              </p>
            </div>

            {/* Drop zone */}
            <div
              className={cn(
                "border-2 border-dashed rounded-2xl p-12 text-center transition-colors cursor-pointer",
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50 hover:bg-muted/30"
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 bg-muted rounded-xl flex items-center justify-center">
                  <Upload className="w-7 h-7 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium text-foreground">
                    {isDragging ? "Drop it here!" : "Click to upload or drag & drop"}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    JPG, PNG, WebP — from your phone, tablet, or desktop
                  </p>
                </div>
              </div>
            </div>

            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={fileInputRef}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCoverFile(f);
              }}
            />

            <p className="text-center text-sm text-muted-foreground">
              No cover yet?{" "}
              <button
                className="underline text-foreground"
                onClick={() => setMode("quick-start")}
              >
                Skip for now and add a URL later
              </button>
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ============================
  // SCREEN: The Book Form
  // (used for all modes once basics are captured)
  // ============================
  const showImportResultBanner = importResult && importResult.found.length > 0;
  const showCoverPreview = !!coverPreview;

  return (
    <AppLayout>
      <div className="min-h-full flex flex-col items-center p-6 md:p-8 pb-16">
        <div className="w-full max-w-2xl space-y-8">
          <div className="pt-2">
            <BackButton
              onClick={() => {
                setImportResult(null);
                if (coverFile) {
                  setCoverFile(null);
                  setCoverPreview("");
                  setMode("cover-upload");
                } else {
                  setMode("select");
                }
              }}
            />
          </div>

          {/* Import result banner */}
          {showImportResultBanner && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-green-900">
                    We found some info from your link!
                  </p>
                  <p className="text-sm text-green-800">
                    <span className="font-medium">Imported:</span>{" "}
                    {importResult.found.join(", ")}
                  </p>
                  {importResult.missing.length > 0 && (
                    <p className="text-sm text-green-700">
                      <span className="font-medium">Still needed:</span>{" "}
                      {importResult.missing.join(", ")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Header */}
          <div>
            <h1 className="text-3xl font-serif font-bold text-foreground">
              {mode === "quick-start"
                ? "Tell us about your book"
                : importResult
                ? "Review your book details"
                : "Your book details"}
            </h1>
            <p className="text-muted-foreground mt-1">
              {mode === "quick-start"
                ? "Just the essentials for now — you can always add more later."
                : "Fill in what you have. Everything except title and name is optional."}
            </p>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

              {/* Cover Preview (cover-upload mode) */}
              {(showCoverPreview || mode === "cover-upload") && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Book Cover</label>
                  {showCoverPreview ? (
                    <div className="flex items-start gap-4">
                      <div className="w-24 h-36 rounded-lg overflow-hidden border shadow-sm shrink-0">
                        <img
                          src={coverPreview}
                          alt="Cover preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 space-y-2">
                        <p className="text-sm text-muted-foreground">
                          {coverFile?.name}
                        </p>
                        <p className="text-xs text-green-600 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Cover ready to upload
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={removeCover}
                        >
                          <X className="w-3 h-3 mr-1" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-5 h-5 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">Click to select a cover image</p>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCoverFile(f);
                    }}
                  />
                </div>
              )}

              {/* Core fields */}
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-base font-medium">
                        Book Title <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g., Walking in Purpose"
                          className="h-12 text-base"
                          autoFocus={mode !== "url-import" || !!importResult}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="authorName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-base font-medium">
                        Author Name <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g., Jane Smith"
                          className="h-12 text-base"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Quick blurb — always visible */}
                <FormField
                  control={form.control}
                  name="blurb"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Short Blurb{" "}
                        <span className="text-muted-foreground font-normal text-xs">
                          optional
                        </span>
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="A 1–3 sentence hook. What makes this book special? Who is it for?"
                          className="h-24 resize-none"
                          {...field}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              {/* Advanced toggle */}
              <div>
                <button
                  type="button"
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-full py-2 border-t border-border pt-4"
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 transition-transform",
                      showAdvanced && "rotate-180"
                    )}
                  />
                  {showAdvanced ? "Hide" : "Add more details"} — genre, audience, keywords, purchase link
                </button>

                {showAdvanced && (
                  <div className="space-y-4 mt-4 pt-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="genre"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Genre</FormLabel>
                            <FormControl>
                              <Input placeholder="Christian Living, Self-Help…" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="targetAudience"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Target Audience</FormLabel>
                            <FormControl>
                              <Input placeholder="Women in ministry, entrepreneurs…" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="tone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Tone / Voice</FormLabel>
                            <FormControl>
                              <Input placeholder="Inspirational, Conversational…" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="launchDate"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Launch Date</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Full Description</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Your Amazon-style book description. More detail means better AI-generated content."
                              className="h-28 resize-none"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="keywords"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Keywords</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="faith, purpose, healing, christian women, devotional"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="amazonLink"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Purchase Link</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="https://amazon.com/dp/…"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    {/* Cover URL — only show if not in cover-upload mode */}
                    {mode !== "cover-upload" && (
                      <FormField
                        control={form.control}
                        name="coverImageUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Cover Image URL</FormLabel>
                            <FormControl>
                              <Input placeholder="https://…" {...field} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Submit */}
              <div className="pt-2 space-y-3 border-t border-border">
                <Button
                  type="submit"
                  disabled={isBusy}
                  className="w-full h-12 text-base"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Creating your project…
                    </>
                  ) : (
                    <>
                      Create Book Project
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  You can update every detail later — even your cover.
                </p>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </AppLayout>
  );
}

// ---------- small helpers ----------
function ModeCard({
  icon,
  iconColor,
  title,
  description,
  badge,
  badgeColor,
  onClick,
}: {
  icon: React.ReactNode;
  iconColor: string;
  title: string;
  description: string;
  badge?: string;
  badgeColor?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group text-left p-6 rounded-2xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-150 flex flex-col gap-4 w-full"
    >
      <div className="flex items-start justify-between">
        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", iconColor)}>
          {icon}
        </div>
        {badge && (
          <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full", badgeColor)}>
            {badge}
          </span>
        )}
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold text-foreground text-lg group-hover:text-primary transition-colors">
          {title}
        </h3>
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
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
    >
      <ArrowLeft className="w-4 h-4" />
      Back
    </button>
  );
}
