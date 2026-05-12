import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useGetDashboardStats } from "@workspace/api-client-react";
import { BookOpen, FileText, Heart, CheckCircle, Plus, TrendingUp, Send } from "lucide-react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";

const STATUS_LABELS: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  none: { label: "No Manuscript", variant: "secondary" },
  uploaded: { label: "Uploaded", variant: "outline" },
  analyzing: { label: "Analyzing...", variant: "outline" },
  analyzed: { label: "Analyzed", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
};

export default function Dashboard() {
  const { data: stats, isLoading } = useGetDashboardStats();

  const statCards = [
    {
      label: "Total Books",
      value: stats?.totalBooks ?? 0,
      icon: BookOpen,
      description: "Book projects",
    },
    {
      label: "Content Pieces",
      value: stats?.totalContentGenerated ?? 0,
      icon: FileText,
      description: "Generated posts",
    },
    {
      label: "Devotionals",
      value: stats?.totalDevotionals ?? 0,
      icon: Heart,
      description: "Weekly devotions",
    },
    {
      label: "Approved",
      value: stats?.totalApproved ?? 0,
      icon: CheckCircle,
      description: "Ready to publish",
    },
  ];

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-serif font-bold">Dashboard</h1>
            <p className="text-muted-foreground mt-1">Welcome back. Here's an overview of your publishing work.</p>
          </div>
          <Link href="/books/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              New Book
            </Button>
          </Link>
        </div>

        {/* Stat Cards */}
        {isLoading ? (
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {statCards.map((stat) => (
              <Card key={stat.label}>
                <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
                  <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {stat.label}
                  </CardTitle>
                  <stat.icon className="h-4 w-4 text-primary/60" />
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="text-3xl font-bold text-foreground">{stat.value}</div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* No books empty state */}
        {!isLoading && stats?.totalBooks === 0 && (
          <Card className="py-16 text-center border-dashed">
            <CardContent>
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <BookOpen className="w-8 h-8 text-primary/50" />
              </div>
              <CardTitle className="text-xl mb-2">No books yet</CardTitle>
              <CardDescription className="mb-6 max-w-sm mx-auto">
                Create your first book project to start generating marketing content, devotionals, and optimization insights.
              </CardDescription>
              <Link href="/books/new">
                <Button size="lg">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Book
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Recent Activity */}
        {!isLoading && stats && stats.totalBooks > 0 && (
          <div className="grid gap-6 md:grid-cols-2">
            {/* Recent Books */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-base">Recent Books</CardTitle>
                  <CardDescription>Your latest projects</CardDescription>
                </div>
                <Link href="/books">
                  <Button variant="ghost" size="sm" className="text-xs">View all</Button>
                </Link>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {stats.recentBooks.map((book) => {
                    const statusInfo = STATUS_LABELS[book.manuscriptStatus] ?? { label: book.manuscriptStatus, variant: "secondary" as const };
                    return (
                      <Link key={book.id} href={`/books/${book.id}`}>
                        <div className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors cursor-pointer border">
                          <div className="w-10 h-14 bg-primary/10 rounded overflow-hidden flex items-center justify-center shrink-0">
                            {book.coverImageUrl ? (
                              <img src={book.coverImageUrl} className="w-full h-full object-cover" alt={book.title} />
                            ) : (
                              <BookOpen className="w-5 h-5 text-primary/30" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm text-foreground truncate">{book.title}</div>
                            <div className="text-xs text-muted-foreground">By {book.authorName}</div>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge variant={statusInfo.variant} className="text-xs h-4 px-1">
                                {statusInfo.label}
                              </Badge>
                              <span className="text-xs text-muted-foreground">{book.contentCount} posts</span>
                            </div>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Content by Platform + Extra Stats */}
            <div className="space-y-4">
              {stats.totalPublished > 0 && (
                <Card>
                  <CardContent className="pt-4 pb-4 flex items-center gap-4">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                      <Send className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <div className="font-bold text-xl">{stats.totalPublished}</div>
                      <div className="text-sm text-muted-foreground">Pieces marked as published</div>
                    </div>
                  </CardContent>
                </Card>
              )}
              {stats.averageOptimizationScore !== null && stats.averageOptimizationScore !== undefined && (
                <Card>
                  <CardContent className="pt-4 pb-4 flex items-center gap-4">
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                      <TrendingUp className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-bold text-xl">{stats.averageOptimizationScore}/100</div>
                      <div className="text-sm text-muted-foreground">Average optimization score</div>
                    </div>
                  </CardContent>
                </Card>
              )}
              {stats.contentByPlatform.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Content by Platform</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {stats.contentByPlatform.slice(0, 5).map((p) => (
                      <div key={p.platform} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center text-xs font-bold shrink-0">
                            {p.platform.charAt(0)}
                          </div>
                          <span className="text-foreground truncate">{p.platform}</span>
                        </div>
                        <span className="font-semibold ml-4">{p.count}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
