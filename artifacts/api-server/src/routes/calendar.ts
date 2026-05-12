import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, contentItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

// Get content calendar for a book
router.get("/books/:id/calendar", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));

  // Group by calendar date
  const byDate: Record<string, typeof items> = {};
  for (const item of items) {
    const date = item.calendarDate ?? item.createdAt.toISOString().split("T")[0];
    if (!byDate[date]) byDate[date] = [];
    byDate[date].push(item);
  }

  const calendar = Object.entries(byDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayItems]) => ({
      date,
      items: dayItems.map(item => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      })),
    }));

  return res.json(calendar);
});

export default router;
