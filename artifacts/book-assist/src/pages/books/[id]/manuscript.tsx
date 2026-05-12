import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { useGetBook, getGetBookQueryKey, useGetAnalysis, getGetAnalysisQueryKey, useRequestManuscriptUploadUrl, useAnalyzeManuscript } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileUp, Sparkles, Loader2, CheckCircle2 } from "lucide-react";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export default function BookManuscript() {
  const [, params] = useRoute("/books/:id/manuscript");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  
  const { data: book } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) }
  });
  
  const { data: analysis } = useGetAnalysis(bookId, {
    query: { enabled: !!bookId, queryKey: getGetAnalysisQueryKey(bookId) }
  });

  const requestUpload = useRequestManuscriptUploadUrl();
  const analyze = useAnalyzeManuscript();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const res = await requestUpload.mutateAsync({
        id: bookId,
        data: { fileName: file.name, fileType: file.type, fileSize: file.size }
      });
      
      // Upload directly to URL
      await fetch(res.uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type }
      });
      
      toast.success("Manuscript uploaded successfully");
      queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
    } catch (err) {
      toast.error("Failed to upload manuscript");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAnalyze = async () => {
    try {
      await analyze.mutateAsync({ id: bookId });
      toast.success("Analysis started");
      queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
      queryClient.invalidateQueries({ queryKey: getGetAnalysisQueryKey(bookId) });
    } catch (err) {
      toast.error("Failed to start analysis");
    }
  };

  if (!book) return null;

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">
        
        {/* Upload Section */}
        <Card className="border-dashed border-2 bg-muted/30">
          <CardContent className="py-12 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mb-4">
              <FileUp className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-medium mb-2">Upload your manuscript</h3>
            <p className="text-muted-foreground mb-6 max-w-md">
              Upload your complete manuscript (PDF, DOCX, TXT, EPUB) to generate tailored marketing content and devotionals.
            </p>
            <input 
              type="file" 
              className="hidden" 
              ref={fileInputRef} 
              onChange={handleFileUpload}
              accept=".pdf,.docx,.txt,.epub"
            />
            <Button 
              onClick={() => fileInputRef.current?.click()} 
              disabled={isUploading}
            >
              {isUploading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Uploading...</> : "Select File"}
            </Button>
            {book.manuscriptStatus !== 'none' && (
               <div className="mt-4 text-sm font-medium text-green-600 flex items-center">
                 <CheckCircle2 className="w-4 h-4 mr-1" /> Manuscript uploaded
               </div>
            )}
          </CardContent>
        </Card>

        {/* Analysis Section */}
        {book.manuscriptStatus !== 'none' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle>AI Analysis</CardTitle>
                <CardDescription>Extract themes, summaries, and core concepts.</CardDescription>
              </div>
              <Button 
                onClick={handleAnalyze} 
                disabled={analyze.isPending || book.manuscriptStatus === 'analyzing'}
                variant={book.manuscriptStatus === 'analyzed' ? "outline" : "default"}
              >
                <Sparkles className="w-4 h-4 mr-2" />
                {book.manuscriptStatus === 'analyzing' ? "Analyzing..." : book.manuscriptStatus === 'analyzed' ? "Re-analyze" : "Analyze Manuscript"}
              </Button>
            </CardHeader>
            {analysis && book.manuscriptStatus === 'analyzed' && (
              <CardContent className="space-y-6 pt-4 border-t">
                <div>
                  <h4 className="font-medium mb-2 text-primary">Chapter Summaries</h4>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{analysis.chapterSummaries}</p>
                </div>
                <div>
                  <h4 className="font-medium mb-2 text-primary">Key Themes</h4>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{analysis.keyThemes}</p>
                </div>
                <div>
                  <h4 className="font-medium mb-2 text-primary">Powerful Quotes</h4>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{analysis.powerfulQuotes}</p>
                </div>
              </CardContent>
            )}
          </Card>
        )}
      </div>
    </BookLayout>
  );
}
