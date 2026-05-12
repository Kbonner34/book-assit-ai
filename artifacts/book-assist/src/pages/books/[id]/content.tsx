import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useListContent,
  getListContentQueryKey,
  useGenerateContent,
  useApproveContent,
  useMarkContentPublished,
  useDuplicateContent,
  useUpdateContent,
  useDeleteContent,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PLATFORMS = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "Twitter/X",
  "Threads",
  "Pinterest",
  "TikTok",
  "YouTube Shorts",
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

  const { data: content, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) },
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

  const togglePlatform = (p: string) =>
    setSelectedPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);

  const toggleType = (t: string) =>
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  const handleGenerate = async () => {
    if (selectedPlatforms.length === 0) { toast.error("Please select at least one platform"); return; }
    if (selectedTypes.length === 0) { toast.error("Please select at least one content type"); return; }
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
    id: number,
    successMsg: string
  ) => {
    try {
      await action.mutateAsync({ id });
      toast.success(successMsg);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Action failed. Please try again.");
    }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Content updated");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to update content");
    }
  };

  const filteredContent =
    filterPlatform === "all" ? content : content?.filter(item => item.platform === filterPlatform);

  const availablePlatforms = [...new Set(content?.map(i => i.platform) ?? [])];

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* Generator Panel */}
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <h2 className="text-lg font-semibold text-primary">Generate Marketing Content</h2>
            <p className="text-sm text-muted-foreground">
              Choose your platforms and content types, then generate a full batch of social-ready posts.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">

            {/* Topic + mode row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium mb-1 block">
                  Topic / Theme <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  placeholder="e.g., healing after loss, faith in uncertainty, launching your book"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {topic ? "Content will be centered on this topic." : "Leave blank to generate from your book's themes."}
                </p>
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">Content Mode</Label>
                <Select value={contentMode} onValueChange={setContentMode}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General Author</SelectItem>
                    <SelectItem value="faith_based">Faith-Based / Devotional</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Shapes tone, hashtags, and framing of all content.</p>
              </div>
            </div>

            {/* Platforms */}
            <div>
              <Label className="text-sm font-medium mb-2 block">Platforms</Label>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      selectedPlatforms.includes(p)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground border-border hover:border-primary/50"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Content Types */}
            <div>
              <Label className="text-sm font-medium mb-2 block">Content Categories</Label>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {CONTENT_TYPES.map(ct => (
                  <div
                    key={ct.value}
                    className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                      selectedTypes.includes(ct.value) ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"
                    }`}
                    onClick={() => toggleType(ct.value)}
                  >
                    <Checkbox
                      id={`ct-${ct.value}`}
                      checked={selectedTypes.includes(ct.value)}
                      onCheckedChange={() => toggleType(ct.value)}
                      className="mt-0.5 shrink-0"
                    />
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
                  <SelectContent>
                    {CALENDAR_DAYS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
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

        {/* Content List */}
        <div className="space-y-4">
          {(content?.length ?? 0) > 0 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {filteredContent?.length ?? 0} of {content?.length ?? 0} pieces
              </p>
              <Select value={filterPlatform} onValueChange={setFilterPlatform}>
                <SelectTrigger className="w-44"><SelectValue placeholder="Filter by platform" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  {availablePlatforms.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {isLoading ? (
              [...Array(6)].map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)
            ) : filteredContent?.length === 0 && content?.length === 0 ? (
              <div className="col-span-full py-16 text-center border rounded-xl bg-card border-dashed">
                <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
                <h3 className="text-lg font-medium mb-1">No content yet</h3>
                <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                  Select your platforms and content types above, then click Generate.
                </p>
              </div>
            ) : filteredContent?.length === 0 ? (
              <div className="col-span-full py-8 text-center text-muted-foreground text-sm">
                No content for this platform filter.
              </div>
            ) : (
              filteredContent?.map(item => (
                <Card key={item.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="secondary" className="text-xs">{item.platform}</Badge>
                        <Badge variant="outline" className="text-xs capitalize">{item.contentType.replace(/_/g, " ")}</Badge>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        {item.isApproved && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                        {item.isPublished && <Send className="w-4 h-4 text-blue-500" />}
                      </div>
                    </div>
                    {item.calendarDate && <p className="text-xs text-muted-foreground mt-1">📅 {item.calendarDate}</p>}
                  </CardHeader>

                  <CardContent className="flex-1 pt-0">
                    {editingId === item.id ? (
                      <div className="space-y-2">
                        <Textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="min-h-[140px] text-sm" />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => handleSaveEdit(item.id)} disabled={update.isPending}>Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                            <X className="w-3 h-3 mr-1" />Cancel
                          </Button>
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

                  <CardFooter className="border-t pt-3 flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      {!item.isApproved && (
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleAction(approve, item.id, "Content approved ✓")} title="Approve">
                          <Check className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {item.isApproved && !item.isPublished && (
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleAction(publish, item.id, "Marked as published")} title="Mark Published">
                          <Send className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => { setEditingId(item.id); setEditContent(item.content); }} title="Edit">
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleAction(duplicate, item.id, "Content duplicated")} title="Duplicate">
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleAction(remove, item.id, "Content deleted")} title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </CardFooter>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
    </BookLayout>
  );
}
