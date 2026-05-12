import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useGetOptimization,
  getGetOptimizationQueryKey,
  useRunOptimizationAnalysis,
} from "@workspace/api-client-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, TrendingUp, AlertTriangle, CheckCircle2, Copy } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Progress } from "@/components/ui/progress";

export default function BookOptimization() {
  const [, params] = useRoute("/books/:id/optimization");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: opt, isLoading } = useGetOptimization(bookId, {
    query: { enabled: !!bookId, queryKey: getGetOptimizationQueryKey(bookId) },
  });

  const analyze = useRunOptimizationAnalysis();

  const handleAnalyze = async () => {
    try {
      await analyze.mutateAsync({ id: bookId });
      toast.success("Optimization analysis complete");
      queryClient.invalidateQueries({ queryKey: getGetOptimizationQueryKey(bookId) });
    } catch {
      toast.error("Failed to run analysis. Please try again.");
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success(`${label} copied to clipboard`);
    });
  };

  const scoreColor = (score: number | null | undefined) => {
    if (!score) return "text-muted-foreground";
    if (score >= 75) return "text-green-600";
    if (score >= 50) return "text-amber-600";
    return "text-red-600";
  };

  const hasReport = opt && (opt.overallScore !== null && opt.overallScore !== undefined);

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-serif font-bold text-foreground">Amazon Optimization</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Score your listing and get actionable improvements for better discoverability.
            </p>
          </div>
          <Button onClick={handleAnalyze} disabled={analyze.isPending}>
            <Sparkles className="w-4 h-4 mr-2" />
            {analyze.isPending ? "Analyzing..." : hasReport ? "Re-run Analysis" : "Run Analysis"}
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-6">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        ) : !hasReport ? (
          <Card className="py-20 text-center border-dashed">
            <CardContent>
              <TrendingUp className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
              <CardTitle className="mb-2 text-lg">No Analysis Yet</CardTitle>
              <CardDescription className="max-w-sm mx-auto">
                Run the analysis to get your listing score, discover gaps, and get optimized copy for your Amazon page.
              </CardDescription>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">

            {/* Score Overview */}
            <div className="grid gap-4 md:grid-cols-4">
              <Card className="md:col-span-1 bg-primary text-primary-foreground">
                <CardContent className="pt-6 pb-6 text-center">
                  <div className="text-6xl font-bold font-serif mb-1">{opt.overallScore ?? 0}</div>
                  <div className="text-primary-foreground/80 text-xs uppercase tracking-widest font-medium">
                    Overall Score
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-3">
                <CardContent className="pt-6 space-y-4">
                  {[
                    { label: "Title", score: opt.titleScore },
                    { label: "Blurb / Description", score: opt.blurbScore },
                    { label: "Keywords", score: opt.keywordScore },
                    { label: "Full Description", score: opt.descriptionScore },
                  ].map(({ label, score }) => (
                    <div key={label}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium">{label}</span>
                        <span className={`font-bold ${scoreColor(score)}`}>{score ?? 0}/100</span>
                      </div>
                      <Progress value={score ?? 0} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Weaknesses & Opportunities */}
            <div className="grid gap-6 md:grid-cols-2">
              {opt.weaknesses && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2 text-amber-600">
                      <AlertTriangle className="w-4 h-4" />
                      Weaknesses to Fix
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                      {opt.weaknesses}
                    </p>
                  </CardContent>
                </Card>
              )}

              {opt.opportunities && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2 text-green-600">
                      <CheckCircle2 className="w-4 h-4" />
                      Opportunities
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                      {opt.opportunities}
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Action Plan */}
            {opt.improvements && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Action Plan</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {opt.improvements}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Optimized Copy */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Optimized Copy</h3>

              {opt.optimizedBlurb && (
                <CopyCard
                  title="Optimized Book Blurb"
                  content={opt.optimizedBlurb}
                  onCopy={() => copyToClipboard(opt.optimizedBlurb!, "Blurb")}
                />
              )}

              {opt.optimizedDescription && (
                <CopyCard
                  title="Optimized Amazon Description"
                  content={opt.optimizedDescription}
                  onCopy={() => copyToClipboard(opt.optimizedDescription!, "Description")}
                />
              )}

              {opt.optimizedKeywords && (
                <CopyCard
                  title="Optimized Keywords"
                  content={opt.optimizedKeywords}
                  onCopy={() => copyToClipboard(opt.optimizedKeywords!, "Keywords")}
                />
              )}

              {opt.optimizedBio && (
                <CopyCard
                  title="Optimized Author Bio"
                  content={opt.optimizedBio}
                  onCopy={() => copyToClipboard(opt.optimizedBio!, "Author bio")}
                />
              )}

              {opt.pressRelease && (
                <CopyCard
                  title="Press Release"
                  content={opt.pressRelease}
                  onCopy={() => copyToClipboard(opt.pressRelease!, "Press release")}
                />
              )}

              {opt.backCoverCopy && (
                <CopyCard
                  title="Back Cover Copy"
                  content={opt.backCoverCopy}
                  onCopy={() => copyToClipboard(opt.backCoverCopy!, "Back cover copy")}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </BookLayout>
  );
}

function CopyCard({
  title,
  content,
  onCopy,
}: {
  title: string;
  content: string;
  onCopy: () => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        <Button variant="ghost" size="sm" onClick={onCopy} className="h-7 text-xs gap-1">
          <Copy className="w-3 h-3" />
          Copy
        </Button>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{content}</p>
      </CardContent>
    </Card>
  );
}
