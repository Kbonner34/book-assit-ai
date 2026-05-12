import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useGetDashboardStats } from "@workspace/api-client-react";
import { BookOpen, FileText, Heart, CheckCircle, TrendingUp } from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: stats, isLoading } = useGetDashboardStats();

  return (
    <AppLayout>
      <div className="p-8 space-y-8 max-w-7xl mx-auto w-full">
        <div>
          <h1 className="text-3xl font-serif font-bold">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Overview of your publishing empire.</p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-4">
             <div className="h-32 bg-muted rounded-xl animate-pulse" />
             <div className="h-32 bg-muted rounded-xl animate-pulse" />
             <div className="h-32 bg-muted rounded-xl animate-pulse" />
             <div className="h-32 bg-muted rounded-xl animate-pulse" />
          </div>
        ) : stats ? (
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Books</CardTitle>
                <BookOpen className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalBooks}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Content Pieces</CardTitle>
                <FileText className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalContentGenerated}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Devotionals</CardTitle>
                <Heart className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalDevotionals}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Approved</CardTitle>
                <CheckCircle className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalApproved}</div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {!isLoading && stats && (
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Recent Books</CardTitle>
                <CardDescription>Your latest projects</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {stats.recentBooks.map((book) => (
                    <Link key={book.id} href={`/books/${book.id}`}>
                      <div className="flex items-center gap-4 p-3 rounded-lg hover:bg-muted transition-colors cursor-pointer border">
                        <div className="w-12 h-16 bg-primary/10 rounded flex items-center justify-center shrink-0 overflow-hidden">
                          {book.coverImageUrl ? (
                            <img src={book.coverImageUrl} className="w-full h-full object-cover" />
                          ) : (
                            <BookOpen className="w-6 h-6 text-primary/40" />
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-foreground">{book.title}</div>
                          <div className="text-sm text-muted-foreground">{book.manuscriptStatus}</div>
                        </div>
                      </div>
                    </Link>
                  ))}
                  {stats.recentBooks.length === 0 && (
                    <div className="text-sm text-muted-foreground py-4 text-center">No recent books found.</div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Content by Platform</CardTitle>
                <CardDescription>Distribution of generated content</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {stats.contentByPlatform.map((platform) => (
                    <div key={platform.platform} className="flex items-center justify-between p-3 rounded-lg border bg-card">
                      <div className="flex items-center gap-3">
                         <div className="w-8 h-8 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center font-medium text-sm">
                           {platform.platform.charAt(0)}
                         </div>
                         <div className="font-medium text-foreground">{platform.platform}</div>
                      </div>
                      <div className="font-bold">{platform.count}</div>
                    </div>
                  ))}
                  {stats.contentByPlatform.length === 0 && (
                    <div className="text-sm text-muted-foreground py-4 text-center">No content generated yet.</div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
