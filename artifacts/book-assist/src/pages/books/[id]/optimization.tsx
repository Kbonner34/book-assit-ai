import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { useGetOptimization, getGetOptimizationQueryKey, useRunOptimizationAnalysis } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, TrendingUp, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export default function BookOptimization() {
  const [, params] = useRoute("/books/:id/optimization");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  
  const { data: opt, isLoading } = useGetOptimization(bookId, {
    query: { enabled: !!bookId, queryKey: getGetOptimizationQueryKey(bookId) }
  });

  const analyze = useRunOptimizationAnalysis();

  const handleAnalyze = async () => {
    try {
      await analyze.mutateAsync({ id: bookId });
      toast.success("Optimization analysis running");
      queryClient.invalidateQueries({ queryKey: getGetOptimizationQueryKey(bookId) });
    } catch(err) {
      toast.error("Failed to run analysis");
    }
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">
        
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-serif font-bold text-foreground">Metadata Optimization</h2>
            <p className="text-muted-foreground mt-1">Enhance your book's discoverability and conversion rate.</p>
          </div>
          <Button onClick={handleAnalyze} disabled={analyze.isPending}>
            <Sparkles className="w-4 h-4 mr-2" />
            {analyze.isPending ? "Analyzing..." : "Run Analysis"}
          </Button>
        </div>

        {isLoading ? (
           <div className="space-y-6">
             <Skeleton className="h-48 w-full" />
             <Skeleton className="h-64 w-full" />
           </div>
        ) : !opt ? (
           <Card className="py-16 text-center border-dashed">
              <TrendingUp className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <CardTitle className="mb-2">No Optimization Report</CardTitle>
              <CardDescription>Run the analysis to get actionable feedback on your book's metadata.</CardDescription>
           </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="md:col-span-1 bg-primary text-primary-foreground">
               <CardContent className="pt-6 text-center">
                 <div className="text-7xl font-bold font-serif mb-2">{opt.overallScore || 0}</div>
                 <div className="text-primary-foreground/80 font-medium tracking-wide uppercase text-sm">Overall Score</div>
                 
                 <div className="mt-8 space-y-4 text-sm">
                   <div className="flex justify-between items-center border-b border-primary-foreground/20 pb-2">
                      <span>Title</span>
                      <span className="font-bold">{opt.titleScore}/100</span>
                   </div>
                   <div className="flex justify-between items-center border-b border-primary-foreground/20 pb-2">
                      <span>Blurb</span>
                      <span className="font-bold">{opt.blurbScore}/100</span>
                   </div>
                   <div className="flex justify-between items-center border-b border-primary-foreground/20 pb-2">
                      <span>Keywords</span>
                      <span className="font-bold">{opt.keywordScore}/100</span>
                   </div>
                 </div>
               </CardContent>
            </Card>

            <div className="md:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center text-amber-600">
                    <AlertTriangle className="w-5 h-5 mr-2" />
                    Opportunities
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-muted-foreground whitespace-pre-wrap">
                  {opt.opportunities || "Run analysis to discover opportunities."}
                </CardContent>
              </Card>

              {opt.optimizedBlurb && (
                <Card>
                  <CardHeader>
                    <CardTitle>Optimized Blurb Suggestion</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {opt.optimizedBlurb}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
        
      </div>
    </BookLayout>
  );
}
