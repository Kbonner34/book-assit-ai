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
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, ExternalLink } from "lucide-react";
import { useState } from "react";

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
});

type EditFormValues = z.infer<typeof editSchema>;

export default function BookOverview() {
  const [, params] = useRoute("/books/:id");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);

  const { data: book } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) },
  });

  const updateBook = useUpdateBook();

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: book
      ? {
          title: book.title,
          authorName: book.authorName,
          blurb: book.blurb ?? "",
          description: book.description ?? "",
          genre: book.genre ?? "",
          targetAudience: book.targetAudience ?? "",
          tone: book.tone ?? "",
          keywords: book.keywords ?? "",
          amazonLink: book.amazonLink ?? "",
          launchDate: book.launchDate ?? "",
          coverImageUrl: book.coverImageUrl ?? "",
        }
      : undefined,
  });

  const onSubmit = (values: EditFormValues) => {
    const clean = Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, v === "" ? undefined : v])
    ) as EditFormValues;

    updateBook.mutate(
      { id: bookId, data: clean },
      {
        onSuccess: () => {
          toast.success("Book updated successfully");
          queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
          queryClient.invalidateQueries({ queryKey: getListBooksQueryKey() });
          setEditOpen(false);
        },
        onError: () => {
          toast.error("Failed to update book");
        },
      }
    );
  };

  if (!book) return null;

  const statusColors: Record<string, string> = {
    none: "secondary",
    uploaded: "outline",
    analyzing: "outline",
    analyzed: "default",
    failed: "destructive",
  };

  const statusLabels: Record<string, string> = {
    none: "No Manuscript",
    uploaded: "Manuscript Uploaded",
    analyzing: "Analyzing...",
    analyzed: "Analysis Complete",
    failed: "Analysis Failed",
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Book Overview</h2>
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Pencil className="w-4 h-4 mr-2" />
                Edit Book
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Edit Book Details</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Book Title *</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="authorName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Author Name *</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="blurb"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Short Blurb</FormLabel>
                        <FormDescription>1–3 sentence hook for social posts.</FormDescription>
                        <FormControl><Textarea className="h-20" {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Description</FormLabel>
                        <FormControl><Textarea className="h-28" {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="genre"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Genre</FormLabel>
                          <FormControl><Input placeholder="Christian Living" {...field} /></FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="targetAudience"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Target Audience</FormLabel>
                          <FormControl><Input placeholder="Women in ministry" {...field} /></FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="tone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Tone / Voice</FormLabel>
                          <FormControl><Input placeholder="Inspirational" {...field} /></FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="launchDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Launch Date</FormLabel>
                          <FormControl><Input type="date" {...field} /></FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="keywords"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Keywords</FormLabel>
                        <FormDescription>Comma-separated for Amazon & content.</FormDescription>
                        <FormControl><Input placeholder="faith, purpose, healing" {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="amazonLink"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Purchase Link</FormLabel>
                        <FormControl><Input placeholder="https://amazon.com/dp/..." {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="coverImageUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cover Image URL</FormLabel>
                        <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                      </FormItem>
                    )}
                  />
                  <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={updateBook.isPending}>
                      {updateBook.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Status</div>
                <Badge variant={(statusColors[book.manuscriptStatus] || "secondary") as any}>
                  {statusLabels[book.manuscriptStatus] || book.manuscriptStatus}
                </Badge>
              </div>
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
              {book.tone && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Tone</div>
                  <div className="font-medium text-sm">{book.tone}</div>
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
                    {book.keywords.split(",").map((kw) => (
                      <span key={kw} className="text-xs px-2 py-0.5 bg-secondary text-secondary-foreground rounded">
                        {kw.trim()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {book.amazonLink && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Purchase Link</div>
                  <a
                    href={book.amazonLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary flex items-center gap-1 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    View Listing
                  </a>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            {book.blurb && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Book Blurb</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed italic">"{book.blurb}"</p>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                  {book.description || (
                    <span className="italic text-muted-foreground/60">
                      No description yet. Click "Edit Book" to add one.
                    </span>
                  )}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Content Stats</CardTitle>
              </CardHeader>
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
        </div>
      </div>
    </BookLayout>
  );
}
