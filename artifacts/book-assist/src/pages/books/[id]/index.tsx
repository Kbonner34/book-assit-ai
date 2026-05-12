import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { useGetBook, getGetBookQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function BookOverview() {
  const [, params] = useRoute("/books/:id");
  const bookId = parseInt(params?.id || "0", 10);
  
  const { data: book } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) }
  });

  if (!book) return null;

  return (
    <BookLayout bookId={bookId}>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
             <CardTitle>Project Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
             <div>
               <div className="text-sm text-muted-foreground mb-1">Genre</div>
               <div className="font-medium">{book.genre || "Not specified"}</div>
             </div>
             <div>
               <div className="text-sm text-muted-foreground mb-1">Target Audience</div>
               <div className="font-medium">{book.targetAudience || "Not specified"}</div>
             </div>
             <div>
               <div className="text-sm text-muted-foreground mb-1">Tone</div>
               <div className="font-medium">{book.tone || "Not specified"}</div>
             </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
             <CardTitle>Description</CardTitle>
          </CardHeader>
          <CardContent>
             <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
               {book.description || "No description provided."}
             </p>
          </CardContent>
        </Card>
      </div>
    </BookLayout>
  );
}
