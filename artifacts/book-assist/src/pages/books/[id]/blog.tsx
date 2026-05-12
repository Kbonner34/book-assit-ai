import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useListContent,
  getListContentQueryKey,
  useGenerateContent,
  useDeleteContent,
  useUpdateContent,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Trash2, FileText, Edit2, X, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

export default function BookBlog() {
  const [, params] = useRoute("/books/:id/blog");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: allContent, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) },
  });

  const generate = useGenerateContent();
  const remove = useDeleteContent();
  const update = useUpdateContent();

  const [topic, setTopic] = useState("");
  const [keyword, setKeyword] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState("conversational");
  const [contentMode, setContentMode] = useState("general");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");

  const blogPosts = allContent?.filter(i => i.contentType === "blog_post") ?? [];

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
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to generate blog post. Please try again.");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await remove.mutateAsync({ id });
      toast.success("Blog post deleted");
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to delete blog post");
    }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Blog post updated");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to update blog post");
    }
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* Generator Panel */}
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <h2 className="text-lg font-semibold text-primary">Blog Post Generator</h2>
            <p className="text-sm text-muted-foreground">
              Generate full blog posts from your book — with SEO title, intro, body sections, CTA, and a social caption version.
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
                <p className="text-xs text-muted-foreground mt-1">Leave blank to generate from your book's themes</p>
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">
                  Keyword / Focus <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  placeholder="e.g., self-published authors, Christian living"
                  value={keyword}
                  onChange={e => setKeyword(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">Target Audience</Label>
                <Input
                  placeholder="e.g., Women in ministry, first-time authors"
                  value={audience}
                  onChange={e => setAudience(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-sm font-medium mb-1 block">Tone</Label>
                <Select value={tone} onValueChange={setTone}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["Conversational", "Professional", "Inspirational", "Educational", "Storytelling", "Devotional"].map(t => (
                      <SelectItem key={t} value={t.toLowerCase()}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-end gap-4">
              <div className="w-52">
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
              </div>
              <div className="flex-1" />
              <Button onClick={handleGenerate} disabled={generate.isPending}>
                <Sparkles className="w-4 h-4 mr-2" />
                {generate.isPending ? "Generating blog post…" : "Generate Blog Post"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Blog Posts List */}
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
                Enter a topic above (or leave it blank to generate from your book's themes) and click Generate.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{blogPosts.length} blog post{blogPosts.length !== 1 ? "s" : ""} generated</p>
              {blogPosts.map(post => {
                const isExpanded = expandedId === post.id;
                const isEditing = editingId === post.id;
                const lines = post.content.split("\n");
                const titleLine = lines.find(l => l.startsWith("TITLE:"))?.replace("TITLE:", "").trim() || "Blog Post";
                const seoLine = lines.find(l => l.startsWith("SEO TITLE:"))?.replace("SEO TITLE:", "").trim();

                return (
                  <Card key={post.id} className="overflow-hidden">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 flex-1">
                          <h3 className="font-serif text-lg font-semibold leading-tight">{titleLine}</h3>
                          {seoLine && <p className="text-xs text-muted-foreground">SEO: {seoLine}</p>}
                          {post.calendarDate && (
                            <p className="text-xs text-muted-foreground">📅 Scheduled: {post.calendarDate}</p>
                          )}
                        </div>
                        <Badge variant="outline" className="text-xs shrink-0">Blog</Badge>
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
                            <Button size="sm" onClick={() => handleSaveEdit(post.id)} disabled={update.isPending}>
                              Save Changes
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                              <X className="w-3 h-3 mr-1" /> Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={`text-sm text-foreground leading-relaxed whitespace-pre-wrap ${isExpanded ? "" : "line-clamp-4"}`}>
                            {post.content}
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : post.id)}
                            className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            {isExpanded ? (
                              <><ChevronUp className="w-3 h-3" /> Show less</>
                            ) : (
                              <><ChevronDown className="w-3 h-3" /> Read full post</>
                            )}
                          </button>
                        </>
                      )}
                    </CardContent>

                    <CardFooter className="border-t pt-3 flex items-center justify-between gap-2">
                      {!isEditing && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingId(post.id);
                            setEditContent(post.content);
                            setExpandedId(null);
                          }}
                        >
                          <Edit2 className="w-3 h-3 mr-1" /> Edit Post
                        </Button>
                      )}
                      <div className="flex-1" />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                        onClick={() => handleDelete(post.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </BookLayout>
  );
}
