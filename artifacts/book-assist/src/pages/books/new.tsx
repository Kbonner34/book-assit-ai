import { AppLayout } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { useCreateBook } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const bookSchema = z.object({
  title: z.string().min(1, "Title is required"),
  authorName: z.string().min(1, "Author name is required"),
  description: z.string().optional(),
  genre: z.string().optional(),
  targetAudience: z.string().optional(),
  tone: z.string().optional(),
});

export default function NewBook() {
  const [, setLocation] = useLocation();
  const createBook = useCreateBook();

  const form = useForm<z.infer<typeof bookSchema>>({
    resolver: zodResolver(bookSchema),
    defaultValues: {
      title: "",
      authorName: "",
      description: "",
      genre: "",
      targetAudience: "",
      tone: "",
    },
  });

  const onSubmit = (values: z.infer<typeof bookSchema>) => {
    createBook.mutate(
      { data: values },
      {
        onSuccess: (book) => {
          setLocation(`/books/${book.id}`);
        },
      }
    );
  };

  return (
    <AppLayout>
      <div className="p-8 max-w-2xl mx-auto w-full space-y-8">
        <div>
          <h1 className="text-3xl font-serif font-bold text-foreground">Add New Book</h1>
          <p className="text-muted-foreground mt-1">Tell us about your book to start generating content.</p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Book Title</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., The Midnight Library" {...field} />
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
                  <FormLabel>Author Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Matt Haig" {...field} />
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
                  <FormLabel>Description / Blurb</FormLabel>
                  <FormControl>
                    <Textarea placeholder="What is your book about?" className="h-32" {...field} />
                  </FormControl>
                  <FormMessage />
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
                    <FormControl>
                      <Input placeholder="e.g., Sci-Fi, Romance" {...field} />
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
                    <FormLabel>Tone</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Inspiring, Dark" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex justify-end gap-4 pt-4">
              <Button variant="outline" type="button" onClick={() => setLocation("/books")}>
                Cancel
              </Button>
              <Button type="submit" disabled={createBook.isPending}>
                {createBook.isPending ? "Saving..." : "Create Book Project"}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </AppLayout>
  );
}
