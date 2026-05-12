import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useListContent,
  getListContentQueryKey,
  useGenerateContent,
  useDeleteContent,
  useUpdateContent,
  useRepurposeContent,
  useImproveContent,
  useOptimizeContent,
  useRestoreContentVersion,
  useGetBook,
  getGetBookQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sparkles, Trash2, FileText, Edit2, X, ChevronDown, ChevronUp,
  ClipboardCopy, Download, Shuffle, Loader2, CheckCircle2,
  Wand2, Zap, History, RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  copyToClipboard, downloadAsTxt, downloadSingleAsCsv,
  buildItemText, type ExportItem,
} from "@/lib/export";
import { cn } from "@/lib/utils";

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

interface ScoreBreakdown {
  hookStrength: number; emotionalImpact: number; clarity: number;
  audienceFit: number; ctaStrength: number; shareability: number;
  seoStrength?: number; faithAlignment?: number; overall: number;
  working: string[]; improve: string[]; nextAction: string;
}

interface HistoryEntry { label: string; content: string; savedAt: string; }

export default function BookBlog() {
  const [, params] = useRoute("/books/:id/blog");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: book } = useGetBook(bookId, { query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) } });
  const { data: allContent, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) },
  });

  const generate = useGenerateContent();
  const repurpose = useRepurposeContent();
  const remove = useDeleteContent();
  const update = useUpdateContent();
  const improve = useImproveContent();
  const optimize = useOptimizeContent();
  const restore = useRestoreContentVersion();

  const [topic, setTopic] = useState("");
  const [keyword, setKeyword] = useState("");
  const [contentMode, setContentMode] = useState("general");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [repurposingId, setRepurposingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [improvingId, setImprovingId] = useState<number | null>(null);
  const [optimizingId, setOptimizingId] = useState<number | null>(null);
  const [showHistoryFor, setShowHistoryFor] = useState<number | null>(null);

  const blogPosts = allContent?.filter(i => i.contentType === "blog_post") ?? [];
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });

  const handleGenerate = async () => {
    try {
      const result = await generate.mutateAsync({
        id: bookId,
        data: {
          contentTypes: ["blog_post"],
          platforms: ["_blog"],
          calendarDays: 30,
          topic: topic || undefined,
          category: keyword || undefined,
          contentMode: contentMode || undefined,
        },
      });
      toast.success(`Generated ${result.length} blog post${result.length !== 1 ? "s" : ""}`);
      invalidate();
    } catch { toast.error("Failed to generate blog post."); }
  };

  const handleRepurpose = async (id: number) => {
    setRepurposingId(id);
    try {
      const result = await repurpose.mutateAsync({ id });
      toast.success(`Repurposed into ${result.length} content pieces — now in your Content Library!`);
      invalidate();
    } catch { toast.error("Failed to repurpose. Please try again."); }
    finally { setRepurposingId(null); }
  };

  const handleDelete = async (id: number) => {
    try { await remove.mutateAsync({ id }); toast.success("Deleted"); invalidate(); }
    catch { toast.error("Failed to delete"); }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Blog post updated");
      setEditingId(null);
      invalidate();
    } catch { toast.error("Failed to update"); }
  };

  const handleImprove = async (id: number, improvementType: string) => {
    setImprovingId(id);
    try {
      await improve.mutateAsync({ id, data: { improvementType } });
      toast.success("Blog post improved");
      invalidate();
    } catch { toast.error("Failed to improve content"); }
    finally { setImprovingId(null); }
  };

  const handleOptimize = async (id: number) => {
    setOptimizingId(id);
    try {
      await optimize.mutateAsync({ id });
      toast.success("Blog post auto-optimized");
      invalidate();
    } catch { toast.error("Failed to optimize"); }
    finally { setOptimizingId(null); }
  };

  const handleRestore = async (itemId: number, versionIndex: number) => {
    try {
      await restore.mutateAsync({ id: itemId, data: { versionIndex } });
      toast.success("Version restored");
      invalidate();
    } catch { toast.error("Failed to restore"); }
  };

  const handleCopy = async (item: ExportItem) => {
    const ok = await copyToClipboard(buildItemText(item));
    if (ok) { setCopiedId(item.id); setTimeout(() => setCopiedId(null), 2000); toast.success("Copied to clipboard"); }
    else toast.error("Copy failed");
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* ── Generator ───────────────────────────────────────────────── */}
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <h2 className="text-lg font-semibold text-primary">Blog Post Generator</h2>
            <p className="text-sm text-muted-foreground">
              Generate full-length blog posts from your book — with SEO title, intro, structured body, CTA, and keywords.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium mb-1 block">
                  Topic / Angle <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  placeholder="e.g., Overcoming imposter syndrome as an author"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">Leave blank to generate from book themes</p>
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">
                  SEO Keyword Focus <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  placeholder="e.g., self-published authors, Christian living"
                  value={keyword}
                  onChange={e => setKeyword(e.target.value)}
                />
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
            <div className="flex justify-end">
              <Button onClick={handleGenerate} disabled={generate.isPending}>
                <Sparkles className="w-4 h-4 mr-2" />
                {generate.isPending ? "Generating…" : "Generate Blog Post"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── Blog Posts ───────────────────────────────────────────────── */}
        <div className="space-y-4">
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(2)].map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
            </div>
          ) : blogPosts.length === 0 ? (
            <div className="py-16 text-center border rounded-xl bg-card border-dashed">
              <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
              <h3 className="text-lg font-medium mb-1">No blog posts yet</h3>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                Enter a topic (or leave blank) and click Generate. Then use "Repurpose" to turn any blog post into 20+ pieces of content.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{blogPosts.length} blog post{blogPosts.length !== 1 ? "s" : ""} generated</p>
              {blogPosts.map(post => {
                const isExpanded = expandedId === post.id;
                const isEditing = editingId === post.id;
                const isCopied = copiedId === post.id;
                const isRepurposing = repurposingId === post.id;
                const isImproving = improvingId === post.id;
                const isOptimizing = optimizingId === post.id;
                const isBusy = isImproving || isOptimizing || isRepurposing;
                const showHistory = showHistoryFor === post.id;

                const lines = post.content.split("\n");
                const titleLine = lines.find(l => l.startsWith("TITLE:"))?.replace("TITLE:", "").trim() || "Blog Post";
                const seoLine = lines.find(l => l.startsWith("SEO TITLE:"))?.replace("SEO TITLE:", "").trim();
                const scoreData = post.scoreBreakdown as ScoreBreakdown | null;
                const history = (Array.isArray(post.rewriteHistory) ? post.rewriteHistory : []) as unknown as HistoryEntry[];
                const exportItem = post as ExportItem;

                return (
                  <Card key={post.id} className="overflow-hidden">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 flex-1 min-w-0">
                          <h3 className="font-serif text-lg font-semibold leading-tight">{titleLine}</h3>
                          {seoLine && <p className="text-xs text-muted-foreground truncate">SEO: {seoLine}</p>}
                          {post.calendarDate && <p className="text-xs text-muted-foreground">📅 {post.calendarDate}</p>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {scoreData && (
                            <div className={cn(
                              "text-xs font-bold px-2 py-0.5 rounded-full text-white",
                              scoreData.overall >= 80 ? "bg-green-500" : scoreData.overall >= 65 ? "bg-amber-500" : "bg-red-400"
                            )}>
                              {scoreData.overall}/100
                            </div>
                          )}
                          <Badge variant="outline" className="text-xs">Blog</Badge>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-0">
                      {isEditing ? (
                        <div className="space-y-3">
                          <Textarea
                            value={editContent}
                            onChange={e => setEditContent(e.target.value)}
                            className="min-h-[400px] text-sm font-mono"
                          />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => handleSaveEdit(post.id)} disabled={update.isPending}>Save Changes</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                              <X className="w-3 h-3 mr-1" />Cancel
                            </Button>
                          </div>
                        </div>
                      ) : isBusy ? (
                        <div className="flex items-center gap-2 py-8 justify-center text-muted-foreground">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span className="text-sm">
                            {isRepurposing ? "Generating repurposed content…" : isOptimizing ? "Optimizing…" : "Improving…"}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className={cn("text-sm text-foreground leading-relaxed whitespace-pre-wrap", !isExpanded && "line-clamp-4")}>
                            {post.content}
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : post.id)}
                            className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            {isExpanded ? <><ChevronUp className="w-3 h-3" />Show less</> : <><ChevronDown className="w-3 h-3" />Read full post</>}
                          </button>
                        </>
                      )}

                      {/* Score breakdown (when expanded) */}
                      {isExpanded && scoreData && (
                        <div className="mt-4 p-3 rounded-lg bg-muted/40 space-y-2">
                          <p className="text-xs font-semibold text-foreground">Quality Score Breakdown</p>
                          {[
                            ["Hook", scoreData.hookStrength], ["Emotional", scoreData.emotionalImpact],
                            ["Clarity", scoreData.clarity], ["Audience Fit", scoreData.audienceFit],
                            ["CTA", scoreData.ctaStrength], ["Shareability", scoreData.shareability],
                            ...(scoreData.seoStrength !== undefined ? [["SEO", scoreData.seoStrength]] : []),
                            ...(scoreData.faithAlignment !== undefined ? [["Faith", scoreData.faithAlignment]] : []),
                          ].map(([label, val]) => (
                            <div key={label as string} className="flex items-center gap-2 text-xs">
                              <span className="w-20 text-muted-foreground">{label as string}</span>
                              <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                                <div
                                  className={cn("h-full rounded-full", (val as number) >= 8 ? "bg-green-500" : (val as number) >= 6 ? "bg-amber-400" : "bg-red-400")}
                                  style={{ width: `${(val as number) * 10}%` }}
                                />
                              </div>
                              <span className="w-4 text-right text-muted-foreground">{val as number}</span>
                            </div>
                          ))}
                          {scoreData.nextAction && (
                            <p className="text-xs text-muted-foreground italic pt-1">→ Suggested: "{scoreData.nextAction}"</p>
                          )}
                        </div>
                      )}
                    </CardContent>

                    <CardFooter className="border-t pt-3 flex flex-col gap-2">
                      {/* Row 1: Improve, Optimize, Copy, Download */}
                      <div className="flex items-center flex-wrap gap-1.5 w-full">
                        {/* Copy */}
                        <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => handleCopy(exportItem)}>
                          {isCopied
                            ? <><CheckCircle2 className="w-3.5 h-3.5 mr-1 text-green-600" />Copied!</>
                            : <><ClipboardCopy className="w-3.5 h-3.5 mr-1" />Copy</>
                          }
                        </Button>

                        {/* Download */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs">
                              <Download className="w-3.5 h-3.5 mr-1" />Download
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onClick={() => { downloadAsTxt(exportItem, book?.title ?? "book"); toast.success("Downloaded TXT"); }}>
                              <Download className="w-4 h-4 mr-2" />Download as TXT
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { downloadSingleAsCsv(exportItem, book?.title ?? "book"); toast.success("Downloaded CSV"); }}>
                              <FileText className="w-4 h-4 mr-2" />Download as CSV
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Improve */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" disabled={isImproving}>
                              <Wand2 className="w-3.5 h-3.5 mr-1" />
                              {isImproving ? "Improving…" : "Improve"}
                              <ChevronDown className="w-3 h-3 ml-1" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent className="w-52">
                            {IMPROVE_OPTIONS.map(group => (
                              <div key={group.group}>
                                <DropdownMenuLabel className="text-xs text-muted-foreground py-1">{group.group}</DropdownMenuLabel>
                                {group.items.map(opt => (
                                  <DropdownMenuItem key={opt.value} onClick={() => handleImprove(post.id, opt.value)}>
                                    {opt.label}
                                  </DropdownMenuItem>
                                ))}
                                {group.group !== "Specific" && <DropdownMenuSeparator />}
                              </div>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Optimize */}
                        <Button
                          variant="ghost" size="sm" className="h-8 px-3 text-xs text-purple-700 hover:bg-purple-50"
                          onClick={() => handleOptimize(post.id)} disabled={isOptimizing}
                        >
                          <Zap className="w-3.5 h-3.5 mr-1" />{isOptimizing ? "…" : "Optimize"}
                        </Button>

                        {/* Edit */}
                        {!isEditing && (
                          <Button variant="ghost" size="sm" className="h-8 px-3 text-xs"
                            onClick={() => { setEditingId(post.id); setEditContent(post.content); setExpandedId(null); }}>
                            <Edit2 className="w-3.5 h-3.5 mr-1" />Edit
                          </Button>
                        )}

                        {/* Repurpose */}
                        <Button
                          variant="outline" size="sm"
                          className="h-8 px-3 text-xs border-primary/40 text-primary hover:bg-primary/10 ml-auto"
                          onClick={() => handleRepurpose(post.id)}
                          disabled={isRepurposing}
                        >
                          {isRepurposing
                            ? <><Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />Repurposing…</>
                            : <><Shuffle className="w-3.5 h-3.5 mr-1" />Repurpose This Blog</>
                          }
                        </Button>

                        {/* Delete */}
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(post.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>

                      {/* Version history */}
                      {history.length > 0 && (
                        <div className="w-full border-t pt-2">
                          <button
                            type="button"
                            onClick={() => setShowHistoryFor(showHistory ? null : post.id)}
                            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <History className="w-3.5 h-3.5" />
                            {history.length} previous version{history.length !== 1 ? "s" : ""}
                            <ChevronDown className={cn("w-3 h-3 ml-1 transition-transform", showHistory && "rotate-180")} />
                          </button>
                          {showHistory && (
                            <div className="mt-2 space-y-1.5">
                              {history.map((entry, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded bg-muted/40">
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium text-foreground">{entry.label}</p>
                                    <p className="text-xs text-muted-foreground truncate">{entry.content.slice(0, 60)}…</p>
                                  </div>
                                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs shrink-0" onClick={() => handleRestore(post.id, idx)}>
                                    <RotateCcw className="w-3 h-3 mr-1" />Restore
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Repurpose Info ───────────────────────────────────────────── */}
        {blogPosts.length > 0 && (
          <Card className="bg-muted/30 border-dashed">
            <CardContent className="pt-6 pb-4">
              <div className="flex items-start gap-3">
                <Shuffle className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium">What does "Repurpose This Blog" generate?</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    One click creates <strong>10 social posts</strong>, <strong>5 quote graphics</strong>, <strong>3 email newsletters</strong>, <strong>3 video scripts</strong>, <strong>3 carousel outlines</strong>, <strong>3 reflection prompts</strong>
                    {contentMode === "faith_based" ? ", and 1 devotional" : ""} — all added to your Content Library with dates and quality scores.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </BookLayout>
  );
}
