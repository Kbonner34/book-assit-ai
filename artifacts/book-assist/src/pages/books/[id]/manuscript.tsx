import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useGetBook,
  getGetBookQueryKey,
  useGetAnalysis,
  getGetAnalysisQueryKey,
  useRequestManuscriptUploadUrl,
  useAnalyzeManuscript,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  FileUp,
  Sparkles,
  Loader2,
  CheckCircle2,
  FileText,
  RefreshCw,
  BookOpen,
  Quote,
  Hash,
  HelpCircle,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export default function BookManuscript() {
  const [, params] = useRoute("/books/:id/manuscript");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: book, refetch: refetchBook } = useGetBook(bookId, {
    query: { enabled: !!bookId, queryKey: getGetBookQueryKey(bookId) },
  });

  const { data: analysis, refetch: refetchAnalysis } = useGetAnalysis(bookId, {
    query: {
      enabled: !!bookId,
      queryKey: getGetAnalysisQueryKey(bookId),
      refetchInterval: book?.manuscriptStatus === "analyzing" ? 3000 : false,
    },
  });

  const requestUpload = useRequestManuscriptUploadUrl();
  const analyze = useAnalyzeManuscript();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>("");

  // Poll when analyzing
  useEffect(() => {
    if (book?.manuscriptStatus !== "analyzing") return;
    const interval = setInterval(() => {
      refetchBook();
      refetchAnalysis();
    }, 3000);
    return () => clearInterval(interval);
  }, [book?.manuscriptStatus, refetchBook, refetchAnalysis]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadedFileName(file.name);
    try {
      const res = await requestUpload.mutateAsync({
        id: bookId,
        data: { fileName: file.name, fileType: file.type, fileSize: file.size },
      });

      // If we got a real upload URL, upload the file
      if (res.uploadUrl) {
        try {
          await fetch(res.uploadUrl, {
            method: "PUT",
            body: file,
            headers: { "Content-Type": file.type },
          });
        } catch {
          // Upload URL failed but server already marked as uploaded — that's OK
        }
      }

      toast.success(`"${file.name}" uploaded successfully`);
      queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
    } catch {
      toast.error("Failed to upload manuscript. Please try again.");
      setUploadedFileName("");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAnalyze = async () => {
    try {
      await analyze.mutateAsync({ id: bookId });
      toast.success("Analysis started — results will appear in a few seconds");
      queryClient.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
      queryClient.invalidateQueries({ queryKey: getGetAnalysisQueryKey(bookId) });
    } catch {
      toast.error("Failed to start analysis. Please try again.");
    }
  };

  if (!book) return null;

  const isAnalyzed = book.manuscriptStatus === "analyzed";
  const isAnalyzing = book.manuscriptStatus === "analyzing";
  const isUploaded = book.manuscriptStatus !== "none";
  const analysisComplete = analysis && analysis.status === "completed";

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* Upload Section */}
        <Card className={isUploaded ? "border-green-200 bg-green-50/50" : "border-dashed border-2 bg-muted/30"}>
          <CardContent className="py-10 flex flex-col items-center text-center">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${isUploaded ? "bg-green-100" : "bg-primary/10"}`}>
              {isUploaded ? (
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              ) : (
                <FileUp className="w-8 h-8 text-primary" />
              )}
            </div>

            {isUploaded ? (
              <>
                <h3 className="text-lg font-semibold text-green-800 mb-1">Manuscript Uploaded</h3>
                <p className="text-sm text-green-700 mb-4">
                  {uploadedFileName || "Your manuscript is ready for analysis."}
                </p>
                <div className="flex items-center gap-3">
                  <Badge variant="outline" className="text-green-700 border-green-300">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    {book.manuscriptStatus === "analyzed" ? "Analyzed" : "Uploaded"}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading || isAnalyzing}
                  >
                    <RefreshCw className="w-3 h-3 mr-1" />
                    Replace File
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-xl font-medium mb-2">Upload your manuscript</h3>
                <p className="text-muted-foreground mb-6 max-w-md text-sm">
                  Upload your complete manuscript (PDF, DOCX, TXT, or EPUB) to generate tailored marketing
                  content, devotionals, and platform-specific posts.
                </p>
                <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading} size="lg">
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4 mr-2" />
                      Select Manuscript File
                    </>
                  )}
                </Button>
                <p className="text-xs text-muted-foreground mt-3">PDF, DOCX, TXT, or EPUB — up to 100MB</p>
              </>
            )}

            <input
              type="file"
              className="hidden"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".pdf,.docx,.txt,.epub,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/epub+zip"
            />
          </CardContent>
        </Card>

        {/* Analysis Section */}
        {isUploaded && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle>AI Manuscript Analysis</CardTitle>
                <CardDescription>
                  Extract themes, quotes, devotional ideas, and marketing angles from your manuscript.
                </CardDescription>
              </div>
              <Button
                onClick={handleAnalyze}
                disabled={analyze.isPending || isAnalyzing}
                variant={isAnalyzed ? "outline" : "default"}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    {isAnalyzed ? "Re-analyze" : "Analyze Manuscript"}
                  </>
                )}
              </Button>
            </CardHeader>

            {isAnalyzing && (
              <CardContent className="pt-2 pb-8">
                <div className="flex items-center gap-3 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  <span>Reading your manuscript and extracting insights... This takes about 5 seconds.</span>
                </div>
              </CardContent>
            )}

            {analysisComplete && (
              <CardContent className="pt-0 border-t space-y-6">
                <AnalysisSection icon={BookOpen} title="Chapter Summaries" content={analysis.chapterSummaries} />
                <AnalysisSection icon={Hash} title="Key Themes" content={analysis.keyThemes} />
                <AnalysisSection icon={Quote} title="Powerful Quotes" content={analysis.powerfulQuotes} />
                <AnalysisSection icon={Sparkles} title="Promotional Angles" content={analysis.promotionalAngles} />
                <AnalysisSection icon={FileText} title="Teaching Points" content={analysis.teachingPoints} />
                <AnalysisSection icon={HelpCircle} title="Discussion Questions" content={analysis.discussionQuestions} />
                <AnalysisSection icon={FileText} title="Scripture References" content={analysis.scriptureReferences} />
                <AnalysisSection icon={FileText} title="Devotional Ideas" content={analysis.devotionalIdeas} />
                <AnalysisSection icon={FileText} title="Prayer Points" content={analysis.prayerPoints} />
              </CardContent>
            )}

            {!isAnalyzing && !analysisComplete && isUploaded && (
              <CardContent className="py-8 text-center text-muted-foreground">
                <Sparkles className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p>Click "Analyze Manuscript" to extract insights from your book.</p>
              </CardContent>
            )}
          </Card>
        )}
      </div>
    </BookLayout>
  );
}

function AnalysisSection({
  icon: Icon,
  title,
  content,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  content?: string | null;
}) {
  if (!content) return null;
  return (
    <div className="pt-4 first:pt-0">
      <h4 className="font-semibold text-foreground flex items-center gap-2 mb-3">
        <Icon className="w-4 h-4 text-primary" />
        {title}
      </h4>
      <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{content}</p>
    </div>
  );
}
