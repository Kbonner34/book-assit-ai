import { AppLayout } from "@/components/layout/app-layout";
import { useGetBook, getGetBookQueryKey } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { Book as BookIcon } from "lucide-react";

interface BookLayoutProps {
  bookId: number;
  children: React.ReactNode;
}

export function BookLayout({ bookId, children }: BookLayoutProps) {
  const [location] = useLocation();
  const { data: book, isLoading } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) }
  });

  const tabs = [
    { label: "Overview", href: `/books/${bookId}` },
    { label: "Manuscript", href: `/books/${bookId}/manuscript` },
    { label: "Content", href: `/books/${bookId}/content` },
    { label: "Devotionals", href: `/books/${bookId}/devotionals` },
    { label: "Blog", href: `/books/${bookId}/blog` },
    { label: "Optimization", href: `/books/${bookId}/optimization` },
    { label: "Calendar", href: `/books/${bookId}/calendar` },
  ];

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-8 space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-8 w-full max-w-lg" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppLayout>
    );
  }

  if (!book) {
    return (
      <AppLayout>
        <div className="p-8">Book not found</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="bg-card border-b border-border p-8 pb-0">
        <div className="flex items-end gap-6 mb-8 max-w-6xl mx-auto">
          <div className="w-32 h-48 bg-muted shrink-0 rounded overflow-hidden shadow-sm border">
            {book.coverImageUrl ? (
              <img src={book.coverImageUrl} alt={book.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary/5">
                <BookIcon className="w-10 h-10 text-primary/30" />
              </div>
            )}
          </div>
          <div className="flex-1 pb-2">
            <h1 className="text-4xl font-serif font-bold text-foreground mb-2">{book.title}</h1>
            <p className="text-xl text-muted-foreground">By {book.authorName}</p>
          </div>
        </div>
        
        <div className="flex gap-6 max-w-6xl mx-auto overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = location === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`pb-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  isActive 
                    ? "border-primary text-primary" 
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>
      
      <div className="p-8 max-w-6xl mx-auto w-full">
        {children}
      </div>
    </AppLayout>
  );
}
