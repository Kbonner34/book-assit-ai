import { AppLayout } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { useCreateBook } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

const bookSchema = z.object({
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

type BookFormValues = z.infer<typeof bookSchema>;

export default function NewBook() {
  const [, setLocation] = useLocation();
  const createBook = useCreateBook();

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

  const onSubmit = (values: BookFormValues) => {
    const cleanValues = Object.fromEntries(
      Object.entries(values).filter(([, v]) => v !== "")
    ) as BookFormValues;

    createBook.mutate(
      { data: cleanValues },
      {
        onSuccess: (book) => {
          toast.success("Book project created!");
          setLocation(`/books/${book.id}`);
        },
        onError: () => {
          toast.error("Failed to create book. Please try again.");
        },
      }
    );
  };

  return (
    <AppLayout>
      <div className="p-6 md:p-8 max-w-3xl mx-auto w-full space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/books">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-serif font-bold text-foreground">New Book Project</h1>
            <p className="text-muted-foreground mt-1">Fill in your book details to start generating content.</p>
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Book Title <span className="text-destructive">*</span></FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Walking in Purpose" {...field} />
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
                        <FormLabel>Author Name <span className="text-destructive">*</span></FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Jane Smith" {...field} />
                        </FormControl>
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
                      <FormDescription>A 1–3 sentence hook for your book. Used in social posts and ads.</FormDescription>
                      <FormControl>
                        <Textarea placeholder="A powerful story of faith, identity, and purpose..." className="h-20" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Description</FormLabel>
                      <FormDescription>Your Amazon-style book description. More detail = better content generation.</FormDescription>
                      <FormControl>
                        <Textarea placeholder="What is your book about? Who is it for? What will readers gain?" className="h-32" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Book Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="genre"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Genre</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Christian Living, Self-Help" {...field} />
                        </FormControl>
                        <FormMessage />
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
                          <Input placeholder="e.g., Women in ministry, entrepreneurs" {...field} />
                        </FormControl>
                        <FormMessage />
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
                          <Input placeholder="e.g., Inspirational, Conversational" {...field} />
                        </FormControl>
                        <FormMessage />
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
                        <FormMessage />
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
                      <FormDescription>Comma-separated keywords for Amazon and content targeting.</FormDescription>
                      <FormControl>
                        <Input placeholder="faith, purpose, healing, christian women, devotional" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Links & Media</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="amazonLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purchase Link</FormLabel>
                      <FormDescription>Amazon, website, or any sales page URL.</FormDescription>
                      <FormControl>
                        <Input placeholder="https://amazon.com/dp/..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="coverImageUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Book Cover Image URL</FormLabel>
                      <FormDescription>Paste a direct URL to your book cover image.</FormDescription>
                      <FormControl>
                        <Input placeholder="https://..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4 pb-8">
              <Link href="/books">
                <Button variant="outline" type="button">Cancel</Button>
              </Link>
              <Button type="submit" disabled={createBook.isPending}>
                {createBook.isPending ? "Creating..." : "Create Book Project"}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </AppLayout>
  );
}
