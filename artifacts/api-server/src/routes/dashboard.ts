import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, contentItemsTable, devotionalsTable, optimizationReportsTable } from "@workspace/db";
import { eq, sql, and } from "drizzle-orm";

const router = Router();

// Get dashboard stats
router.get("/dashboard/stats", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const books = await db.select().from(booksTable).where(eq(booksTable.clerkUserId, userId));
  const bookIds = books.map(b => b.id);

  if (bookIds.length === 0) {
    return res.json({
      totalBooks: 0,
      totalContentGenerated: 0,
      totalDevotionals: 0,
      totalApproved: 0,
      totalPublished: 0,
      averageOptimizationScore: null,
      recentBooks: [],
      contentByPlatform: [],
    });
  }

  // Get content stats
  const allContent = await db.select().from(contentItemsTable).where(
    sql`${contentItemsTable.bookId} = ANY(${sql`ARRAY[${sql.join(bookIds.map(id => sql`${id}`), sql`, `)}]::int[]`})`
  );

  const allDevotionals = await db.select({ id: devotionalsTable.id }).from(devotionalsTable).where(
    sql`${devotionalsTable.bookId} = ANY(${sql`ARRAY[${sql.join(bookIds.map(id => sql`${id}`), sql`, `)}]::int[]`})`
  );

  const allReports = await db.select().from(optimizationReportsTable).where(
    sql`${optimizationReportsTable.bookId} = ANY(${sql`ARRAY[${sql.join(bookIds.map(id => sql`${id}`), sql`, `)}]::int[]`})`
  );

  const totalApproved = allContent.filter(c => c.isApproved).length;
  const totalPublished = allContent.filter(c => c.isPublished).length;

  const scoresWithValues = allReports.filter(r => r.overallScore !== null).map(r => r.overallScore as number);
  const averageOptimizationScore = scoresWithValues.length > 0
    ? Math.round(scoresWithValues.reduce((a, b) => a + b, 0) / scoresWithValues.length)
    : null;

  // Content by platform
  const platformCounts: Record<string, number> = {};
  for (const item of allContent) {
    platformCounts[item.platform] = (platformCounts[item.platform] || 0) + 1;
  }
  const contentByPlatform = Object.entries(platformCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([platform, count]) => ({ platform, count }));

  // Recent books with counts
  const recentBooks = await Promise.all(
    books.slice(0, 5).map(async (book) => {
      const contentCount = allContent.filter(c => c.bookId === book.id).length;
      const devotionalCount = allDevotionals.filter(d => {
        const devForBook = allContent.filter(c => c.bookId === book.id);
        return devForBook.length > 0;
      }).length;
      return {
        ...book,
        contentCount,
        devotionalCount,
        createdAt: book.createdAt.toISOString(),
        updatedAt: book.updatedAt.toISOString(),
      };
    })
  );

  return res.json({
    totalBooks: books.length,
    totalContentGenerated: allContent.length,
    totalDevotionals: allDevotionals.length,
    totalApproved,
    totalPublished,
    averageOptimizationScore,
    recentBooks,
    contentByPlatform,
  });
});

export default router;
