import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import {
  booksTable,
  manuscriptAnalysisTable,
  contentItemsTable,
  devotionalsTable,
} from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  CreateBookBody,
  UpdateBookBody,
} from "@workspace/api-zod";

const router = Router();

// List all books for user
router.get("/books", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const books = await db.select().from(booksTable).where(eq(booksTable.clerkUserId, userId));

  // Enrich with counts
  const enriched = await Promise.all(
    books.map(async (book) => {
      const [contentCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(contentItemsTable)
        .where(eq(contentItemsTable.bookId, book.id));
      const [devotionalCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(devotionalsTable)
        .where(eq(devotionalsTable.bookId, book.id));
      return {
        ...book,
        contentCount: Number(contentCount?.count ?? 0),
        devotionalCount: Number(devotionalCount?.count ?? 0),
        createdAt: book.createdAt.toISOString(),
        updatedAt: book.updatedAt.toISOString(),
      };
    })
  );

  return res.json(enriched);
});

// Create book
router.post("/books", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const parsed = CreateBookBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [book] = await db
    .insert(booksTable)
    .values({ ...parsed.data, clerkUserId: userId, manuscriptStatus: "none" })
    .returning();

  return res.status(201).json({
    ...book,
    contentCount: 0,
    devotionalCount: 0,
    createdAt: book.createdAt.toISOString(),
    updatedAt: book.updatedAt.toISOString(),
  });
});

// Get single book
router.get("/books/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));

  if (!book) return res.status(404).json({ error: "Book not found" });

  const [contentCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(contentItemsTable)
    .where(eq(contentItemsTable.bookId, id));
  const [devotionalCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(devotionalsTable)
    .where(eq(devotionalsTable.bookId, id));

  return res.json({
    ...book,
    contentCount: Number(contentCount?.count ?? 0),
    devotionalCount: Number(devotionalCount?.count ?? 0),
    createdAt: book.createdAt.toISOString(),
    updatedAt: book.updatedAt.toISOString(),
  });
});

// Update book
router.patch("/books/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const parsed = UpdateBookBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [existing] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!existing) return res.status(404).json({ error: "Book not found" });

  const [book] = await db
    .update(booksTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(booksTable.id, id))
    .returning();

  const [contentCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(contentItemsTable)
    .where(eq(contentItemsTable.bookId, id));
  const [devotionalCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(devotionalsTable)
    .where(eq(devotionalsTable.bookId, id));

  return res.json({
    ...book,
    contentCount: Number(contentCount?.count ?? 0),
    devotionalCount: Number(devotionalCount?.count ?? 0),
    createdAt: book.createdAt.toISOString(),
    updatedAt: book.updatedAt.toISOString(),
  });
});

// Delete book
router.delete("/books/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [existing] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!existing) return res.status(404).json({ error: "Book not found" });

  await db.delete(contentItemsTable).where(eq(contentItemsTable.bookId, id));
  await db.delete(devotionalsTable).where(eq(devotionalsTable.bookId, id));
  await db.delete(manuscriptAnalysisTable).where(eq(manuscriptAnalysisTable.bookId, id));
  await db.delete(booksTable).where(eq(booksTable.id, id));

  return res.status(204).send();
});

export default router;
