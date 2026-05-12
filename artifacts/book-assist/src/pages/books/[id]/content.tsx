import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useListContent,
  getListContentQueryKey,
  useGetContentMemory,
  getGetContentMemoryQueryKey,
  useGenerateContent,
  useApproveContent,
  useMarkContentPublished,
  useDuplicateContent,
  useUpdateContent,
  useDeleteContent,
  useGetBook,
  getGetBookQueryKey,
  useImproveContent,
  useOptimizeContent,
  useRestoreContentVersion,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Sparkles, Check, FileText, Trash2, Copy, Send,
  CheckCircle2, Edit2, X, Download, ClipboardCopy,
  BarChart3, ChevronDown, FileDown, Wand2, Zap,
  History, RotateCcw, TrendingUp, TrendingDown, Minus,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  copyToClipboard, downloadAsTxt, downloadSingleAsCsv,
  downloadAllAsCsv, downloadAllAsTxt, buildItemText, type ExportItem,
} from "@/lib/export";
import { cn } from "@/lib/utils";

const PLATFORMS = ["Instagram", "Facebook", "LinkedIn", "Twitter/X", "Threads", "Pinterest", "TikTok", "YouTube Shorts"];

const CONTENT_TYPES = [
  { value: "caption", label: "Caption", desc: "Short social caption" },
  { value: "post", label: "Post", desc: "Platform post" },
  { value: "quote_graphic", label: "Quote Graphic", desc: "Shareable quote" },
  { value: "teaching_point", label: "Teaching Point", desc: "Educational content" },
  { value: "reader_reflection", label: "Reader Reflection", desc: "Engagement prompt" },
  { value: "behind_the_book", label: "Behind the Book", desc: "Author story" },
  { value: "storytelling", label: "Storytelling", desc: "Story-based post" },
  { value: "script", label: "Video Script", desc: "TikTok / Reels" },
  { value: "newsletter", label: "Newsletter", desc: "Email content" },
  { value: "carousel_outline", label: "Carousel Outline", desc: "Slide-by-slide" },
  { value: "evergreen", label: "Evergreen Promo", desc: "Always-relevant" },
  { value: "announcement", label: "Launch Announcement", desc: "Launch messaging" },
];

const IMPROVE_OPTIONS = [
  { group: "Length", items: [
    { value: "make_shorter", label: "Make shorter" },
    { value: "make_longer", label: "Make longer" },
  ]},
  { group: "Tone", items: [
    { value: "make_more_emotional", label: "Make more emotional" },
    { value: "make_more_bold", label: "Make more bold" },
    { value: "make_more_professional", label: "Make more professional" },
    { value: "make_more_inspirational", label: "Make more inspirational" },
    { value: "make_more_devotional", label: "Make more devotional" },
    { value: "make_more_viral", label: "Make more viral / social" },
  ]},
  { group: "Specific", items: [
    { value: "rewrite_hook", label: "Rewrite the hook" },
    { value: "strengthen_cta", label: "Strengthen CTA" },
    { value: "add_storytelling", label: "Add storytelling" },
    { value: "add_scripture", label: "Add scripture" },
    { value: "remove_scripture", label: "Remove scripture" },
    { value: "less_ai_generated", label: "Make less AI-generated" },
  ]},
];

type CalendarDays = 7 | 14 | 30 | 90;

interface ScoreBreakdown {
  hookStrength: number; emotionalImpact: number; clarity: number;
  audienceFit: number; ctaStrength: number; shareability: number;
  seoStrength?: number; faithAlignment?: number; overall: number;
  working: string[]; improve: string[]; nextAction: string;
}

function ScoreBadge({ score, onClick }: { score: number; onClick: () => void }) {
  const color = score >= 80 ? "bg-green-500" : score >= 65 ? "bg-amber-500" : "bg-red-400";
  return (
    <button
      type="button"
      onClick={onClick}
      title="Click to see score breakdown"
      className={cn("w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 hover:opacity-80 transition-opacity", color)}
    >
      {score}
    </button>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const color = value >= 8 ? "bg-green-500" : value >= 6 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-28 text-muted-foreground shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${value * 10}%` }} />
      </div>
      <span className="w-6 text-right font-medium text-muted-foreground">{value}</span>
    </div>
  );
}

function ScorePanel({ score }: { score: ScoreBreakdown }) {
  const entries: [string, number][] = [
    ["Hook Strength", score.hookStrength],
    ["Emotional Impact", score.emotionalImpact],
    ["Clarity", score.clarity],
    ["Audience Fit", score.audienceFit],
    ["CTA Strength", score.ctaStrength],
    ["Shareability", score.shareability],
    ...(score.seoStrength !== undefined ? [["SEO Strength", score.seoStrength] as [string, number]] : []),
    ...(score.faithAlignment !== undefined ? [["Faith Alignment", score.faithAlignment] as [string, number]] : []),
  ];

  return (
    <div className="border-t pt-3 pb-2 px-4 space-y-3 bg-muted/30">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">Content Quality Score</span>
        <span className={cn("text-sm font-bold", score.overall >= 80 ? "text-green-600" : score.overall >= 65 ? "text-amber-600" : "text-red-500")}>
          {score.overall}/100
        </span>
      </div>
      <div className="space-y-1.5">
        {entries.map(([label, val]) => <ScoreBar key={label} label={label} value={val} />)}
      </div>
      {score.working.length > 0 && (
        <div className="space-y-1">
          {score.working.map((w, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs text-green-700">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
          {score.improve.map((w, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs text-amber-700">
              <TrendingDown className="w-3 h-3 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
      {score.nextAction && (
        <p className="text-xs text-muted-foreground italic">→ Suggested: "{score.nextAction}"</p>
      )}
    </div>
  );
}

interface HistoryEntry { label: string; content: string; savedAt: string; }

function HistoryPanel({ history, onRestore }: { history: HistoryEntry[]; onRestore: (idx: number) => void }) {
  const [open, setOpen] = useState(false);
  if (!history || history.length === 0) return null;
  return (
    <div className="border-t">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-1.5 px-4 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors"
      >
        <History className="w-3.5 h-3.5" />
        {history.length} previous version{history.length !== 1 ? "s" : ""}
        <ChevronDown className={cn("w-3 h-3 ml-auto transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="px-4 pb-3 space-y-1.5">
          {history.map((entry, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded bg-muted/40 hover:bg-muted/60 transition-colors">
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{entry.label}</p>
                <p className="text-xs text-muted-foreground truncate">{entry.content.slice(0, 60)}…</p>
              </div>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs shrink-0" onClick={() => onRestore(idx)}>
                <RotateCcw className="w-3 h-3 mr-1" />Restore
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BookContent() {
  const [, params] = useRoute("/books/:id/content");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: book } = useGetBook(bookId, { query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) } });
  const { data: content, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) },
  });
  const { data: memory } = useGetContentMemory(bookId, {
    query: { enabled: !!bookId && (content?.length ?? 0) > 0, queryKey: getGetContentMemoryQueryKey(bookId) },
  });

  const generate = useGenerateContent();
  const approve = useApproveContent();
  const publish = useMarkContentPublished();
  const duplicate = useDuplicateContent();
  const update = useUpdateContent();
  const remove = useDeleteContent();
  const improve = useImproveContent();
  const optimize = useOptimizeContent();
  const restore = useRestoreContentVersion();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(["Instagram", "Facebook", "LinkedIn", "Twitter/X"]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(["caption", "quote_graphic", "teaching_point", "reader_reflection"]);
  const [calendarDays, setCalendarDays] = useState("30");
  const [filterPlatform, setFilterPlatform] = useState("all");
  const [topic, setTopic] = useState("");
  const [contentMode, setContentMode] = useState("general");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showMemory, setShowMemory] = useState(false);
  const [showScoreFor, setShowScoreFor] = useState<Set<number>>(new Set());
  const [improvingId, setImprovingId] = useState<number | null>(null);
  const [optimizingId, setOptimizingId] = useState<number | null>(null);

  const toggleScore = (id: number) =>
    setShowScoreFor(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const togglePlatform = (p: string) =>
    setSelectedPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);
  const toggleType = (t: string) =>
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  const toggleSelect = (id: number) =>
    setSelectedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });

  const handleGenerate = async () => {
    if (!selectedPlatforms.length) { toast.error("Select at least one platform"); return; }
    if (!selectedTypes.length) { toast.error("Select at least one content type"); return; }
    try {
      const result = await generate.mutateAsync({
        id: bookId,
        data: {
          contentTypes: selectedTypes,
          platforms: selectedPlatforms,
          calendarDays: parseInt(calendarDays) as CalendarDays,
          topic: topic || undefined,
          contentMode: contentMode || undefined,
        },
      });
      toast.success(`Generated ${result.length} content pieces`);
      invalidate();
    } catch { toast.error("Failed to generate content. Please try again."); }
  };

  const handleSimpleAction = async (
    action: { mutateAsync: (args: { id: number }) => Promise<unknown> },
    id: number, msg: string
  ) => {
    try { await action.mutateAsync({ id }); toast.success(msg); invalidate(); }
    catch { toast.error("Action failed."); }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Content updated");
      setEditingId(null);
      invalidate();
    } catch { toast.error("Failed to update content"); }
  };

  const handleImprove = async (id: number, improvementType: string) => {
    setImprovingId(id);
    try {
      await improve.mutateAsync({ id, data: { improvementType } });
      toast.success("Content improved");
      invalidate();
    } catch { toast.error("Failed to improve content"); }
    finally { setImprovingId(null); }
  };

  const handleOptimize = async (id: number) => {
    setOptimizingId(id);
    try {
      await optimize.mutateAsync({ id });
      toast.success("Content optimized based on score analysis");
      invalidate();
    } catch { toast.error("Failed to optimize content"); }
    finally { setOptimizingId(null); }
  };

  const handleRestore = async (itemId: number, versionIndex: number) => {
    try {
      await restore.mutateAsync({ id: itemId, data: { versionIndex } });
      toast.success("Version restored");
      invalidate();
    } catch { toast.error("Failed to restore version"); }
  };

  const handleCopy = async (item: ExportItem) => {
    const ok = await copyToClipboard(buildItemText(item));
    toast[ok ? "success" : "error"](ok ? "Copied to clipboard" : "Copy failed");
  };

  const handleExportAll = (format: "csv" | "txt") => {
    if (!content?.length) { toast.error("No content to export"); return; }
    if (format === "csv") downloadAllAsCsv(content as ExportItem[], book?.title ?? "book");
    else downloadAllAsTxt(content as ExportItem[], book?.title ?? "book");
    toast.success(`Exported ${content.length} items as ${format.toUpperCase()}`);
  };

  const handleExportSelected = (format: "csv" | "txt") => {
    const items = content?.filter(i => selectedIds.has(i.id)) as ExportItem[] | undefined;
    if (!items?.length) { toast.error("Select items to export"); return; }
    if (format === "csv") downloadAllAsCsv(items, book?.title ?? "book");
    else downloadAllAsTxt(items, book?.title ?? "book");
    toast.success(`Exported ${items.length} selected items`);
  };

  const filteredContent = filterPlatform === "all" ? content : content?.filter(i => i.platform === filterPlatform);
  const availablePlatforms = [...new Set(content?.map(i => i.platform) ?? [])];

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* ── Generator ──────────────────────────────────────────────────── */}
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <h2 className="text-lg font-semibold text-primary">Generate Marketing Content</h2>
            <p className="text-sm text-muted-foreground">
              Choose platforms and content types, then generate a full batch of social-ready posts.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium mb-1 block">
                  Topic / Theme <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  placeholder="e.g., healing after loss, faith in uncertainty"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {topic ? "Content centered on this topic." : "Leave blank to draw from your book's themes."}
                </p>
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">Content Mode</Label>
                <Select value={contentMode} onValueChange={setContentMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General Author</SelectItem>
                    <SelectItem value="faith_based">Faith-Based / Devotional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-sm font-medium mb-2 block">Platforms</Label>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map(p => (
                  <button key={p} type="button" onClick={() => togglePlatform(p)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                      selectedPlatforms.includes(p) ? "bg-primary text-primary-foreground border-primary" : "bg-background text-foreground border-border hover:border-primary/50"
                    )}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-sm font-medium mb-2 block">Content Categories</Label>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {CONTENT_TYPES.map(ct => (
                  <div key={ct.value}
                    className={cn("flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors", selectedTypes.includes(ct.value) ? "border-primary bg-primary/5" : "border-border hover:border-primary/30")}
                    onClick={() => toggleType(ct.value)}>
                    <Checkbox checked={selectedTypes.includes(ct.value)} onCheckedChange={() => toggleType(ct.value)} className="mt-0.5 shrink-0" />
                    <div>
                      <Label className="text-xs font-medium cursor-pointer leading-tight">{ct.label}</Label>
                      <p className="text-xs text-muted-foreground leading-tight">{ct.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div>
                <Label className="text-sm font-medium mb-1 block">Calendar Length</Label>
                <Select value={calendarDays} onValueChange={setCalendarDays}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[["7", "7 Days"], ["14", "14 Days"], ["30", "30 Days"], ["90", "90 Days"]].map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1" />
              <Button onClick={handleGenerate} disabled={generate.isPending} className="self-end">
                <Sparkles className="w-4 h-4 mr-2" />
                {generate.isPending ? "Generating…" : `Generate ${selectedPlatforms.length * selectedTypes.length} Pieces`}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── Content Memory ──────────────────────────────────────────────── */}
        {memory && memory.totalGenerated > 0 && (
          <Card>
            <div className="p-4 cursor-pointer" onClick={() => setShowMemory(v => !v)}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  <span className="text-base font-semibold">Content Memory</span>
                  <span className="text-xs text-muted-foreground">— {memory.totalGenerated} pieces · {memory.totalApproved} approved · {memory.totalPublished} published</span>
                </div>
                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", showMemory && "rotate-180")} />
              </div>
            </div>
            {showMemory && (
              <CardContent className="pt-0 space-y-4 border-t">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Used Platforms</p>
                    <div className="flex flex-wrap gap-1.5">
                      {memory.usedPlatforms.map(p => (
                        <span key={p.platform} className="text-xs px-2 py-0.5 bg-secondary rounded-full">
                          {p.platform} <span className="text-muted-foreground">×{p.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Used Categories</p>
                    <div className="flex flex-wrap gap-1.5">
                      {memory.usedTypes.map(t => (
                        <span key={t.contentType} className="text-xs px-2 py-0.5 bg-secondary rounded-full">
                          {t.contentType.replace(/_/g, " ")} <span className="text-muted-foreground">×{t.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                {memory.recentHooks.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Recently Used Hooks</p>
                    <ul className="space-y-1">
                      {memory.recentHooks.slice(0, 5).map((hook, i) => (
                        <li key={i} className="text-xs text-muted-foreground pl-3 border-l-2 border-border">
                          "{hook.slice(0, 100)}{hook.length > 100 ? "…" : ""}"
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        )}

        {/* ── Content List ────────────────────────────────────────────────── */}
        <div className="space-y-4">
          {(content?.length ?? 0) > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-3">
              <p className="text-sm text-muted-foreground">
                {filteredContent?.length ?? 0} of {content?.length ?? 0} pieces
                {selectedIds.size > 0 && <span className="ml-2 text-primary font-medium">· {selectedIds.size} selected</span>}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedIds.size > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm">
                        <FileDown className="w-3.5 h-3.5 mr-1.5" />Export Selected <ChevronDown className="w-3 h-3 ml-1" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleExportSelected("csv")}><FileText className="w-4 h-4 mr-2" />Download as CSV</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleExportSelected("txt")}><Download className="w-4 h-4 mr-2" />Download as TXT</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Download className="w-3.5 h-3.5 mr-1.5" />Export All <ChevronDown className="w-3 h-3 ml-1" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleExportAll("csv")}><FileText className="w-4 h-4 mr-2" />All as CSV</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExportAll("txt")}><Download className="w-4 h-4 mr-2" />All as TXT</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Select value={filterPlatform} onValueChange={setFilterPlatform}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="Filter platform" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Platforms</SelectItem>
                    {availablePlatforms.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {isLoading ? (
              [...Array(6)].map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)
            ) : filteredContent?.length === 0 && !content?.length ? (
              <div className="col-span-full py-16 text-center border rounded-xl bg-card border-dashed">
                <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
                <h3 className="text-lg font-medium mb-1">No content yet</h3>
                <p className="text-muted-foreground text-sm max-w-xs mx-auto">Select platforms and content types above, then click Generate.</p>
              </div>
            ) : filteredContent?.length === 0 ? (
              <div className="col-span-full py-8 text-center text-muted-foreground text-sm">No content for this platform filter.</div>
            ) : (
              filteredContent?.map(item => {
                const isSelected = selectedIds.has(item.id);
                const showScore = showScoreFor.has(item.id);
                const scoreData = item.scoreBreakdown as ScoreBreakdown | null;
                const history = (Array.isArray(item.rewriteHistory) ? item.rewriteHistory : []) as { label: string; content: string; savedAt: string }[];
                const isImproving = improvingId === item.id;
                const isOptimizing = optimizingId === item.id;
                const exportItem = item as ExportItem;

                return (
                  <Card key={item.id} className={cn("flex flex-col transition-all", isSelected && "ring-2 ring-primary")}>
                    {/* Header */}
                    <CardHeader className="pb-2">
                      <div className="flex items-start gap-2">
                        <Checkbox checked={isSelected} onCheckedChange={() => toggleSelect(item.id)} className="shrink-0 mt-0.5" />
                        <div className="flex flex-wrap gap-1 flex-1 min-w-0">
                          <Badge variant="secondary" className="text-xs">{item.platform}</Badge>
                          <Badge variant="outline" className="text-xs capitalize">{item.contentType.replace(/_/g, " ")}</Badge>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.isApproved && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                          {item.isPublished && <Send className="w-4 h-4 text-blue-500" />}
                          {item.score != null && (
                            <ScoreBadge score={item.score} onClick={() => toggleScore(item.id)} />
                          )}
                        </div>
                      </div>
                      {item.calendarDate && (
                        <p className="text-xs text-muted-foreground mt-1 pl-6">📅 {item.calendarDate}</p>
                      )}
                    </CardHeader>

                    {/* Body */}
                    <CardContent className="flex-1 pt-0">
                      {editingId === item.id ? (
                        <div className="space-y-2">
                          <Textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="min-h-[140px] text-sm" />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => handleSaveEdit(item.id)} disabled={update.isPending}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}><X className="w-3 h-3 mr-1" />Cancel</Button>
                          </div>
                        </div>
                      ) : (isImproving || isOptimizing) ? (
                        <div className="flex items-center justify-center h-32 gap-2 text-muted-foreground">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span className="text-sm">{isOptimizing ? "Optimizing…" : "Improving…"}</span>
                        </div>
                      ) : (
                        <>
                          <p className="text-sm text-foreground leading-relaxed line-clamp-6 whitespace-pre-wrap">{item.content}</p>
                          {item.hashtags && (
                            <div className="flex flex-wrap gap-1 mt-3">
                              {item.hashtags.split(" ").slice(0, 4).map(tag => (
                                <span key={tag} className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded">{tag}</span>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </CardContent>

                    {/* Score panel */}
                    {showScore && scoreData && <ScorePanel score={scoreData} />}

                    {/* Footer actions */}
                    <CardFooter className="border-t pt-2 pb-2 flex flex-col gap-1.5 items-stretch">
                      {/* Row 1: Improve + Optimize + Copy + Save */}
                      <div className="flex items-center gap-1 flex-wrap">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" disabled={isImproving}>
                              <Wand2 className="w-3.5 h-3.5 mr-1" />
                              {isImproving ? "Improving…" : "Improve"}
                              <ChevronDown className="w-3 h-3 ml-1" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-52">
                            {IMPROVE_OPTIONS.map(group => (
                              <div key={group.group}>
                                <DropdownMenuLabel className="text-xs text-muted-foreground py-1">{group.group}</DropdownMenuLabel>
                                {group.items.map(opt => (
                                  <DropdownMenuItem key={opt.value} onClick={() => handleImprove(item.id, opt.value)}>
                                    {opt.label}
                                  </DropdownMenuItem>
                                ))}
                                {group.group !== "Specific" && <DropdownMenuSeparator />}
                              </div>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <Button
                          variant="ghost" size="sm" className="h-8 px-2 text-xs text-purple-700 hover:bg-purple-50"
                          onClick={() => handleOptimize(item.id)}
                          disabled={isOptimizing}
                          title="Auto-optimize based on score"
                        >
                          <Zap className="w-3.5 h-3.5 mr-1" />
                          {isOptimizing ? "…" : "Optimize"}
                        </Button>

                        <div className="flex-1" />

                        <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => handleCopy(exportItem)}>
                          <ClipboardCopy className="w-3.5 h-3.5 mr-1" />Copy
                        </Button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs">
                              <Download className="w-3.5 h-3.5 mr-1" />Save
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { downloadAsTxt(exportItem, book?.title ?? "book"); toast.success("Downloaded TXT"); }}>
                              <Download className="w-4 h-4 mr-2" />Download TXT
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { downloadSingleAsCsv(exportItem, book?.title ?? "book"); toast.success("Downloaded CSV"); }}>
                              <FileText className="w-4 h-4 mr-2" />Download CSV
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      {/* Row 2: Approve, Publish, Edit, Dup, Delete */}
                      <div className="flex items-center gap-1">
                        {!item.isApproved && (
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-green-700 hover:bg-green-50"
                            onClick={() => handleSimpleAction(approve, item.id, "Approved ✓")}>
                            <Check className="w-3.5 h-3.5 mr-1" />Approve
                          </Button>
                        )}
                        {item.isApproved && !item.isPublished && (
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-blue-700 hover:bg-blue-50"
                            onClick={() => handleSimpleAction(publish, item.id, "Marked published")}>
                            <Send className="w-3.5 h-3.5 mr-1" />Publish
                          </Button>
                        )}
                        <div className="flex-1" />
                        <Button variant="ghost" size="icon" className="h-8 w-8"
                          onClick={() => { setEditingId(item.id); setEditContent(item.content); }}>
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8"
                          onClick={() => handleSimpleAction(duplicate, item.id, "Duplicated")}>
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => handleSimpleAction(remove, item.id, "Deleted")}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardFooter>

                    {/* History panel */}
                    <HistoryPanel history={history} onRestore={idx => handleRestore(item.id, idx)} />
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </div>
    </BookLayout>
  );
}
