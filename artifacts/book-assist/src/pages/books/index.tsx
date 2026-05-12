import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useListBooks } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Plus, Book as BookIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function BooksList() {
  const { data: books, isLoading } = useListBooks();

  return (
    <AppLayout>
      <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-serif font-bold text-foreground">My Books</h1>
            <p className="text-muted-foreground mt-1">Manage your book projects and generated content.</p>
          </div>
          <Link href="/books/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              New Book Project
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="h-48 w-full rounded-none" />
                <CardHeader>
                  <Skeleton className="h-6 w-3/4 mb-2" />
                  <Skeleton className="h-4 w-1/2" />
                </CardHeader>
              </Card>
            ))}
          </div>
        ) : books?.length === 0 ? (
          <Card className="text-center py-16 px-6">
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <BookIcon className="w-8 h-8 text-muted-foreground" />
            </div>
            <CardTitle className="text-xl mb-2">No books yet</CardTitle>
            <CardDescription className="mb-6 max-w-md mx-auto">
              Add your first book project to start generating marketing content, devotionals, and optimizing your manuscript.
            </CardDescription>
            <Link href="/books/new">
              <Button>
                <Plus className="w-4 h-4 mr-2" />
                Add Your First Book
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {books?.map((book) => (
              <Link key={book.id} href={`/books/${book.id}`}>
                <Card className="overflow-hidden hover:border-primary/50 transition-colors cursor-pointer h-full flex flex-col">
                  {book.coverImageUrl ? (
                    <div className="aspect-[3/2] overflow-hidden bg-muted">
                      <img src={book.coverImageUrl} alt={book.title} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="aspect-[3/2] bg-primary/10 flex items-center justify-center">
                      <BookIcon className="w-12 h-12 text-primary/40" />
                    </div>
                  )}
                  <CardHeader>
                    <CardTitle className="line-clamp-1">{book.title}</CardTitle>
                    <CardDescription>By {book.authorName}</CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto">
                     <div className="flex gap-4 text-sm text-muted-foreground">
                        <div><span className="font-medium text-foreground">{book.contentCount}</span> posts</div>
                        <div><span className="font-medium text-foreground">{book.devotionalCount}</span> devos</div>
                     </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
