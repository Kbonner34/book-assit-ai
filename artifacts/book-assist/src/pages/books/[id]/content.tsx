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
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sparkles,
  Check,
  FileText,
  Trash2,
  Copy,
  Send,
  CheckCircle2,
  Edit2,
  X,
  Download,
  ClipboardCopy,
  BarChart3,
  ChevronDown,
  FileDown,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  copyToClipboard,
  downloadAsTxt,
  downloadSingleAsCsv,
  downloadAllAsCsv,
  downloadAllAsTxt,
  buildItemText,
  type ExportItem,
} from "@/lib/export";

const PLATFORMS = [
  "Instagram", "Facebook", "LinkedIn", "Twitter/X", "Threads",
  "Pinterest", "TikTok", "YouTube Shorts",
];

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

const CALENDAR_DAYS = [
  { value: "7", label: "7 Days" },
  { value: "14", label: "14 Days" },
  { value: "30", label: "30 Days" },
  { value: "90", label: "90 Days" },
];

type CalendarDays = 7 | 14 | 30 | 90;

export default function BookContent() {
  const [, params] = useRoute("/books/:id/content");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: book } = useGetBook(bookId, { query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) } });
  const { data: content, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) },
  });
  const { data: memory } = useGetContentMemory(bookId, {
    query: {
      enabled: !!bookId && (content?.length ?? 0) > 0,
      queryKey: getGetContentMemoryQueryKey(bookId),
    },
  });

  const generate = useGenerateContent();
  const approve = useApproveContent();
  const publish = useMarkContentPublished();
  const duplicate = useDuplicateContent();
  const update = useUpdateContent();
  const remove = useDeleteContent();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(["Instagram", "Facebook", "LinkedIn", "Twitter/X"]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(["caption", "quote_graphic", "teaching_point", "reader_reflection"]);
  const [calendarDays, setCalendarDays] = useState<string>("30");
  const [filterPlatform, setFilterPlatform] = useState<string>("all");
  const [topic, setTopic] = useState("");
  const [contentMode, setContentMode] = useState<string>("general");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showMemory, setShowMemory] = useState(false);

  const togglePlatform = (p: string) =>
    setSelectedPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);
  const toggleType = (t: string) =>
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  const toggleSelect = (id: number) =>
    setSelectedIds(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const handleGenerate = async () => {
    if (selectedPlatforms.length === 0) { toast.error("Select at least one platform"); return; }
    if (selectedTypes.length === 0) { toast.error("Select at least one content type"); return; }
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
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to generate content. Please try again.");
    }
  };

  const handleAction = async (
    action: { mutateAsync: (args: { id: number }) => Promise<unknown> },
    id: number, successMsg: string
  ) => {
    try {
      await action.mutateAsync({ id });
      toast.success(successMsg);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch { toast.error("Action failed. Please try again."); }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Content updated");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch { toast.error("Failed to update content"); }
  };

  const handleCopy = async (item: ExportItem) => {
    const ok = await copyToClipboard(buildItemText(item));
    toast[ok ? "success" : "error"](ok ? "Copied to clipboard" : "Copy failed — try selecting and copying manually");
  };

  const handleDownloadTxt = (item: ExportItem) => {
    downloadAsTxt(item, book?.title ?? "book");
    toast.success("Downloaded as TXT");
  };

  const handleDownloadCsv = (item: ExportItem) => {
    downloadSingleAsCsv(item, book?.title ?? "book");
    toast.success("Downloaded as CSV");
  };

  const handleExportAll = (format: "csv" | "txt") => {
    if (!content || content.length === 0) { toast.error("No content to export"); return; }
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

  const filteredContent = filterPlatform === "all" ? content : content?.filter(item => item.platform === filterPlatform);
  const availablePlatforms = [...new Set(content?.map(i => i.platform) ?? [])];

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* ── Generator ─────────────────────────────────────────────────── */}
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
                  {topic ? "Content will be centered on this topic." : "Leave blank to draw from your book's themes."}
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
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      selectedPlatforms.includes(p)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground border-border hover:border-primary/50"
                    }`}>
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
                    className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                      selectedTypes.includes(ct.value) ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"
                    }`}
                    onClick={() => toggleType(ct.value)}>
                    <Checkbox id={`ct-${ct.value}`} checked={selectedTypes.includes(ct.value)} onCheckedChange={() => toggleType(ct.value)} className="mt-0.5 shrink-0" />
                    <div>
                      <Label htmlFor={`ct-${ct.value}`} className="text-xs font-medium cursor-pointer leading-tight">{ct.label}</Label>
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
                  <SelectContent>{CALENDAR_DAYS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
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

        {/* ── Content Memory ─────────────────────────────────────────────── */}
        {memory && memory.totalGenerated > 0 && (
          <Card>
            <CardHeader className="pb-2 cursor-pointer" onClick={() => setShowMemory(v => !v)}>
              <div className="flex items-center justify-between">
                <CardHeader className="p-0">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" />
                    <h3 className="text-base font-semibold">Content Memory</h3>
                    <span className="text-xs text-muted-foreground">— {memory.totalGenerated} pieces generated</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {memory.totalApproved} approved · {memory.totalPublished} published · New content avoids repeating these
                  </p>
                </CardHeader>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showMemory ? "rotate-180" : ""}`} />
              </div>
            </CardHeader>
            {showMemory && (
              <CardContent className="pt-0 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Used Content Categories</p>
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
                {memory.usedCtAs.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Used CTAs</p>
                    <div className="flex flex-wrap gap-1.5">
                      {memory.usedCtAs.slice(0, 6).map((cta, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 bg-muted rounded border">{cta}</span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        )}

        {/* ── Content List Header ────────────────────────────────────────── */}
        <div className="space-y-4">
          {(content?.length ?? 0) > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <p className="text-sm text-muted-foreground">
                  {filteredContent?.length ?? 0} of {content?.length ?? 0} pieces
                  {selectedIds.size > 0 && <span className="ml-2 text-primary font-medium">· {selectedIds.size} selected</span>}
                </p>
              </div>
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

          {/* ── Grid ──────────────────────────────────────────────────────── */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {isLoading ? (
              [...Array(6)].map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)
            ) : filteredContent?.length === 0 && content?.length === 0 ? (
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
                const exportItem = item as ExportItem;
                return (
                  <Card key={item.id} className={`flex flex-col transition-all ${isSelected ? "ring-2 ring-primary" : ""}`}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelect(item.id)}
                            className="shrink-0"
                          />
                          <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary" className="text-xs">{item.platform}</Badge>
                            <Badge variant="outline" className="text-xs capitalize">{item.contentType.replace(/_/g, " ")}</Badge>
                          </div>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          {item.isApproved && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                          {item.isPublished && <Send className="w-4 h-4 text-blue-500" />}
                        </div>
                      </div>
                      {item.calendarDate && <p className="text-xs text-muted-foreground mt-1 pl-6">📅 {item.calendarDate}</p>}
                    </CardHeader>

                    <CardContent className="flex-1 pt-0">
                      {editingId === item.id ? (
                        <div className="space-y-2">
                          <Textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="min-h-[140px] text-sm" />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => handleSaveEdit(item.id)} disabled={update.isPending}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}><X className="w-3 h-3 mr-1" />Cancel</Button>
                          </div>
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

                    <CardFooter className="border-t pt-2 pb-2 flex items-center gap-1 flex-wrap">
                      {/* Primary actions */}
                      <div className="flex gap-1 flex-wrap">
                        <Button
                          variant="ghost" size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => handleCopy(exportItem)}
                          title="Copy to clipboard"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5 mr-1" />Copy
                        </Button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" title="Download">
                              <Download className="w-3.5 h-3.5 mr-1" />Save
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onClick={() => handleDownloadTxt(exportItem)}>
                              <Download className="w-4 h-4 mr-2" />Download TXT
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDownloadCsv(exportItem)}>
                              <FileText className="w-4 h-4 mr-2" />Download CSV
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        {!item.isApproved && (
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-green-700 hover:bg-green-50"
                            onClick={() => handleAction(approve, item.id, "Approved ✓")} title="Approve">
                            <Check className="w-3.5 h-3.5 mr-1" />Approve
                          </Button>
                        )}
                        {item.isApproved && !item.isPublished && (
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-blue-700 hover:bg-blue-50"
                            onClick={() => handleAction(publish, item.id, "Marked published")} title="Mark Published">
                            <Send className="w-3.5 h-3.5 mr-1" />Publish
                          </Button>
                        )}
                      </div>

                      <div className="flex-1" />

                      {/* Secondary actions */}
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8"
                          onClick={() => { setEditingId(item.id); setEditContent(item.content); }} title="Edit">
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8"
                          onClick={() => handleAction(duplicate, item.id, "Duplicated")} title="Duplicate">
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => handleAction(remove, item.id, "Deleted")} title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardFooter>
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
