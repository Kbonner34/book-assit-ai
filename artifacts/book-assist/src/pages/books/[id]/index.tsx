import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useGetBook,
  getGetBookQueryKey,
  useUpdateBook,
  getListBooksQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, ExternalLink, Mic2, CheckCircle2, Upload, X, ImagePlus, Loader2 } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";

const BRAND_VOICE_PRESETS = [
  { value: "bold_and_direct", label: "Bold & Direct", desc: "No fluff. Strong, confident openers.", color: "bg-red-50 border-red-200 text-red-800" },
  { value: "warm_and_personal", label: "Warm & Personal", desc: "Vulnerable, \"I\" voice, relational tone.", color: "bg-rose-50 border-rose-200 text-rose-800" },
  { value: "inspirational", label: "Inspirational", desc: "Uplifting, hope-forward, motivating.", color: "bg-amber-50 border-amber-200 text-amber-800" },
  { value: "teaching_focused", label: "Teaching-Focused", desc: "Lesson-based, step-by-step clarity.", color: "bg-blue-50 border-blue-200 text-blue-800" },
  { value: "storytelling", label: "Storytelling", desc: "Narrative-driven, anecdote-first.", color: "bg-violet-50 border-violet-200 text-violet-800" },
  { value: "devotional", label: "Devotional", desc: "Scripture-grounded, faith-centered.", color: "bg-sky-50 border-sky-200 text-sky-800" },
  { value: "professional", label: "Professional", desc: "Formal, polished, LinkedIn-ready.", color: "bg-slate-50 border-slate-200 text-slate-800" },
  { value: "sales_focused", label: "Sales-Focused", desc: "Benefit-driven, results-oriented.", color: "bg-green-50 border-green-200 text-green-800" },
  { value: "custom", label: "Custom Voice", desc: "Define your own voice below.", color: "bg-muted border-border text-foreground" },
];

const editSchema = z.object({
  title: z.string().min(1, "Title is required"),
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

type EditFormValues = z.infer<typeof editSchema>;

export default function BookOverview() {
  const [, params] = useRoute("/books/:id");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [brandVoice, setBrandVoice] = useState<string>("");
  const [brandVoiceCustomInstructions, setBrandVoiceCustomInstructions] = useState<string>("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const coverFileRef = useRef<HTMLInputElement>(null);
  const [voiceSaved, setVoiceSaved] = useState(false);

  const { data: book } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) },
  });

  useEffect(() => {
    if (book?.brandVoice && !brandVoice) setBrandVoice(book.brandVoice);
    if (book?.brandVoiceCustomInstructions && !brandVoiceCustomInstructions)
      setBrandVoiceCustomInstructions(book.brandVoiceCustomInstructions);
  }, [book?.brandVoice, book?.brandVoiceCustomInstructions]);

  const updateBook = useUpdateBook();

  const handleCoverFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Please select an image file."); return; }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }, []);

  const uploadCoverImage = async (file: File): Promise<string | null> => {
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
      if (uploadUrl) await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (objectPath) return `/api/storage/objects/${(objectPath as string).replace(/^\/objects\//, "")}`;
      return null;
    } catch { return null; }
  };

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: book
      ? {
          title: book.title, authorName: book.authorName, blurb: book.blurb ?? "",
          description: book.description ?? "", genre: book.genre ?? "",
          targetAudience: book.targetAudience ?? "", tone: book.tone ?? "",
          keywords: book.keywords ?? "", amazonLink: book.amazonLink ?? "",
          launchDate: book.launchDate ?? "", coverImageUrl: book.coverImageUrl ?? "",
          campaignPhase: book.campaignPhase ?? "", contentMode: book.contentMode ?? "",
        }
      : undefined,
  });

  const watchedCoverUrl = form.watch("coverImageUrl");

  const onSubmit = async (values: EditFormValues) => {
    setIsUploadingCover(true);
    try {
      let finalCoverUrl = values.coverImageUrl || "";
      if (coverFile) {
        const uploaded = await uploadCoverImage(coverFile);
        if (uploaded) finalCoverUrl = uploaded;
        else toast.error("Cover upload failed — book saved without the new cover.");
      }
      const clean = Object.fromEntries(
        Object.entries({ ...values, coverImageUrl: finalCoverUrl || undefined }).map(([k, v]) => [k, v === "" ? undefined : v])
      ) as EditFormValues;
      updateBook.mutate({ id: bookId, data: clean }, {
        onSuccess: () => {
          toast.success("Book updated successfully");
          setCoverFile(null);
          setCoverPreview("");
          queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
          queryClient.invalidateQueries({ queryKey: getListBooksQueryKey() });
          setEditOpen(false);
        },
        onError: () => toast.error("Failed to update book"),
      });
    } finally {
      setIsUploadingCover(false);
    }
  };

  const saveVoice = () => {
    const effectiveVoice = brandVoice || (book?.brandVoice ?? "");
    updateBook.mutate({
      id: bookId,
      data: {
        brandVoice: effectiveVoice || undefined,
        brandVoiceCustomInstructions: brandVoiceCustomInstructions || undefined,
      } as Parameters<typeof updateBook.mutate>[0]["data"],
    }, {
      onSuccess: () => {
        toast.success("Brand voice saved");
        queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
        setVoiceSaved(true);
        setTimeout(() => setVoiceSaved(false), 2000);
      },
      onError: () => toast.error("Failed to save brand voice"),
    });
  };

  if (!book) return null;

  const statusColors: Record<string, string> = { none: "secondary", uploaded: "outline", analyzing: "outline", analyzed: "default", failed: "destructive" };
  const statusLabels: Record<string, string> = { none: "No Manuscript", uploaded: "Manuscript Uploaded", analyzing: "Analyzing...", analyzed: "Analysis Complete", failed: "Analysis Failed" };

  const activeVoice = brandVoice || book.brandVoice || "";
  const activeInstructions = brandVoiceCustomInstructions || book.brandVoiceCustomInstructions || "";

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Book Overview</h2>
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Pencil className="w-4 h-4 mr-2" />Edit Book
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Edit Book Details</DialogTitle></DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="title" render={({ field }) => (
                      <FormItem><FormLabel>Book Title *</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="authorName" render={({ field }) => (
                      <FormItem><FormLabel>Author Name *</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="blurb" render={({ field }) => (
                    <FormItem><FormLabel>Short Blurb</FormLabel><FormDescription>1–3 sentence hook for social posts.</FormDescription><FormControl><Textarea className="h-20" {...field} /></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem><FormLabel>Full Description</FormLabel><FormControl><Textarea className="h-28" {...field} /></FormControl></FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="genre" render={({ field }) => (
                      <FormItem><FormLabel>Genre</FormLabel><FormControl><Input placeholder="Christian Living" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="targetAudience" render={({ field }) => (
                      <FormItem><FormLabel>Target Audience</FormLabel><FormControl><Input placeholder="Women in ministry" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="tone" render={({ field }) => (
                      <FormItem><FormLabel>Tone / Voice</FormLabel><FormControl><Input placeholder="Inspirational" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="launchDate" render={({ field }) => (
                      <FormItem><FormLabel>Launch Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="campaignPhase" render={({ field }) => (
                      <FormItem><FormLabel>Campaign Phase</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl><SelectTrigger><SelectValue placeholder="Select phase" /></SelectTrigger></FormControl>
                          <SelectContent>
                            {[["pre_launch", "Pre-Launch"], ["launch_week", "Launch Week"], ["published", "Published"], ["evergreen", "Evergreen"]].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="contentMode" render={({ field }) => (
                      <FormItem><FormLabel>Content Mode</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl><SelectTrigger><SelectValue placeholder="Select mode" /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="general">General Author</SelectItem>
                            <SelectItem value="faith_based">Faith-Based</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="keywords" render={({ field }) => (
                    <FormItem><FormLabel>Keywords</FormLabel><FormDescription>Comma-separated for Amazon & content.</FormDescription><FormControl><Input placeholder="faith, purpose, healing" {...field} /></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="amazonLink" render={({ field }) => (
                    <FormItem><FormLabel>Purchase Link</FormLabel><FormControl><Input placeholder="https://amazon.com/dp/..." {...field} /></FormControl></FormItem>
                  )} />
                  {/* Book Cover — smart upload/preview field */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Book Cover</label>
                    {coverPreview ? (
                      /* Just-uploaded file — show preview with remove option */
                      <div className="flex items-start gap-4 p-3 bg-muted/30 rounded-xl border">
                        <img src={coverPreview} alt="New cover" className="w-20 rounded-lg object-cover aspect-[3/4] border shadow-sm shrink-0" />
                        <div className="space-y-2 pt-1 flex-1">
                          <p className="text-sm font-medium text-green-700">New cover ready to save</p>
                          <p className="text-xs text-muted-foreground truncate">{coverFile?.name}</p>
                          <Button type="button" size="sm" variant="outline" onClick={() => { setCoverFile(null); setCoverPreview(""); }}>
                            <X className="w-3 h-3 mr-1.5" /> Remove
                          </Button>
                        </div>
                      </div>
                    ) : watchedCoverUrl ? (
                      /* Existing cover URL (imported or previously uploaded) */
                      <div className="flex items-start gap-4 p-3 bg-muted/30 rounded-xl border">
                        <img
                          src={watchedCoverUrl}
                          alt="Book cover"
                          className="w-20 rounded-lg object-cover aspect-[3/4] border shadow-sm shrink-0"
                          onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                        <div className="space-y-2 pt-1 flex-1">
                          <p className="text-sm font-medium">Imported cover image</p>
                          <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => coverFileRef.current?.click()}>
                            <Upload className="w-3 h-3 mr-1.5" /> Upload Different Cover
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="w-full text-muted-foreground" onClick={() => form.setValue("coverImageUrl", "")}>
                            <X className="w-3 h-3 mr-1.5" /> Remove Cover
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* No cover — show upload area */
                      <div
                        className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer hover:bg-muted/30 hover:border-primary/50 transition-colors"
                        onClick={() => coverFileRef.current?.click()}
                      >
                        <ImagePlus className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                        <p className="text-sm font-medium">Upload Cover Image</p>
                        <p className="text-xs text-muted-foreground mt-0.5">JPG, PNG, WebP — from phone, tablet, or desktop</p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      ref={coverFileRef}
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleCoverFile(f); }}
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={updateBook.isPending || isUploadingCover}>
                      {isUploadingCover ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Uploading cover…</> : updateBook.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Left column */}
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle className="text-base">Project Details</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Status</div>
                  <Badge variant={(statusColors[book.manuscriptStatus] || "secondary") as "secondary" | "outline" | "default" | "destructive"}>{statusLabels[book.manuscriptStatus] || book.manuscriptStatus}</Badge>
                </div>
                {book.campaignPhase && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Campaign Phase</div>
                    <Badge variant="outline" className="capitalize">{book.campaignPhase.replace("_", " ")}</Badge>
                  </div>
                )}
                {book.contentMode && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Content Mode</div>
                    <Badge variant="outline">{book.contentMode === "faith_based" ? "Faith-Based" : "General Author"}</Badge>
                  </div>
                )}
                {book.genre && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Genre</div>
                    <div className="font-medium text-sm">{book.genre}</div>
                  </div>
                )}
                {book.targetAudience && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Target Audience</div>
                    <div className="font-medium text-sm">{book.targetAudience}</div>
                  </div>
                )}
                {book.launchDate && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Launch Date</div>
                    <div className="font-medium text-sm">{book.launchDate}</div>
                  </div>
                )}
                {book.keywords && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Keywords</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {book.keywords.split(",").map(kw => (
                        <span key={kw} className="text-xs px-2 py-0.5 bg-secondary text-secondary-foreground rounded">{kw.trim()}</span>
                      ))}
                    </div>
                  </div>
                )}
                {book.amazonLink && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Purchase Link</div>
                    <a href={book.amazonLink} target="_blank" rel="noopener noreferrer" className="text-sm text-primary flex items-center gap-1 hover:underline">
                      <ExternalLink className="w-3 h-3" />View Listing
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Content Stats */}
            <Card>
              <CardHeader><CardTitle className="text-base">Content Stats</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-muted/50 rounded-lg">
                    <div className="text-3xl font-bold text-primary">{book.contentCount}</div>
                    <div className="text-xs text-muted-foreground mt-1">Content Pieces</div>
                  </div>
                  <div className="text-center p-4 bg-muted/50 rounded-lg">
                    <div className="text-3xl font-bold text-primary">{book.devotionalCount}</div>
                    <div className="text-xs text-muted-foreground mt-1">Devotionals</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right column */}
          <div className="space-y-6">
            {book.blurb && (
              <Card>
                <CardHeader><CardTitle className="text-base">Book Blurb</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed italic">"{book.blurb}"</p>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader><CardTitle className="text-base">Description</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                  {book.description || <span className="italic text-muted-foreground/60">No description yet. Click "Edit Book" to add one.</span>}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Brand Voice Section */}
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Mic2 className="w-4 h-4 text-primary" />
              Brand Voice
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Choose a writing voice and add custom instructions. All generated content for this book will follow your brand voice.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Voice presets */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {BRAND_VOICE_PRESETS.map(preset => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setBrandVoice(preset.value)}
                  className={cn(
                    "text-left p-3 rounded-xl border-2 transition-all text-sm",
                    preset.color,
                    activeVoice === preset.value ? "ring-2 ring-offset-1 ring-primary shadow-sm" : "hover:opacity-80"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs">{preset.label}</span>
                    {activeVoice === preset.value && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </div>
                  <p className="text-xs opacity-75 leading-tight">{preset.desc}</p>
                </button>
              ))}
            </div>

            {/* Custom instructions */}
            <div className="space-y-2">
              <label className="text-sm font-medium block">
                Custom Instructions <span className="text-muted-foreground font-normal">(optional)</span>
              </label>
              <Textarea
                placeholder={`Examples:\n• Words to always use: authentic, real, grounded\n• Words to avoid: hustle, grind, empire\n• Tone: conversational but authoritative\n• Faith language level: moderate — scripture references welcome\n• Audience style: speak to women leaders, not general public`}
                value={activeInstructions}
                onChange={e => setBrandVoiceCustomInstructions(e.target.value)}
                className="min-h-[100px] text-sm"
              />
              <p className="text-xs text-muted-foreground">These instructions will shape the tone, word choice, and framing of all generated content.</p>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={saveVoice}
                disabled={updateBook.isPending}
                variant={voiceSaved ? "outline" : "default"}
                className={voiceSaved ? "border-green-500 text-green-700" : ""}
              >
                {voiceSaved ? (
                  <><CheckCircle2 className="w-4 h-4 mr-2 text-green-600" />Voice Saved</>
                ) : updateBook.isPending ? "Saving…" : "Save Brand Voice"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </BookLayout>
  );
}
