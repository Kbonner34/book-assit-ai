import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, contentItemsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  GenerateContentBody,
  UpdateContentBody,
} from "@workspace/api-zod";

const router = Router();

const PLATFORMS = ["Instagram", "Facebook", "Threads", "LinkedIn", "Pinterest", "Twitter/X", "TikTok", "YouTube Shorts"];
const CONTENT_TYPES = ["caption", "post", "script", "newsletter", "hashtags", "quote_graphic", "carousel_outline", "announcement", "email_subject", "cta"];

// List content for a book
router.get("/books/:id/content", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));
  return res.json(items.map(item => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  })));
});

// Generate content
router.post("/books/:id/content/generate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const parsed = GenerateContentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const { contentTypes, platforms, calendarDays } = parsed.data;
  const selectedPlatforms = platforms && platforms.length > 0 ? platforms : PLATFORMS.slice(0, 4);
  const days = calendarDays ?? 30;

  const generated: typeof contentItemsTable.$inferSelect[] = [];

  for (const platform of selectedPlatforms) {
    for (const contentType of contentTypes) {
      const content = generateContentForPlatform(book, platform, contentType);
      if (!content) continue;

      // Assign a calendar date within the selected range
      const daysOffset = Math.floor(Math.random() * days);
      const calendarDate = new Date();
      calendarDate.setDate(calendarDate.getDate() + daysOffset);
      const calendarDateStr = calendarDate.toISOString().split("T")[0];

      const [item] = await db.insert(contentItemsTable).values({
        bookId: id,
        contentType,
        platform,
        content: content.body,
        hashtags: content.hashtags,
        callToAction: content.cta,
        score: content.score,
        recommendedFormat: content.format,
        calendarDate: calendarDateStr,
        isApproved: false,
        isPublished: false,
      }).returning();

      generated.push(item);
    }
  }

  return res.json(generated.map(item => ({
    ...item,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  })));
});

// Update content
router.patch("/content/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const parsed = UpdateContentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();

  return res.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() });
});

// Delete content
router.delete("/content/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  await db.delete(contentItemsTable).where(eq(contentItemsTable.id, id));
  return res.status(204).send();
});

// Approve content
router.post("/content/:id/approve", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isApproved: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() });
});

// Mark content published
router.post("/content/:id/mark-published", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isPublished: true, isApproved: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() });
});

// Duplicate content
router.post("/content/:id/duplicate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [dup] = await db.insert(contentItemsTable).values({
    bookId: item.bookId,
    contentType: item.contentType,
    platform: item.platform,
    content: item.content,
    hashtags: item.hashtags,
    callToAction: item.callToAction,
    score: item.score,
    isApproved: false,
    isPublished: false,
    recommendedFormat: item.recommendedFormat,
    calendarDate: item.calendarDate,
  }).returning();

  return res.status(201).json({ ...dup, createdAt: dup.createdAt.toISOString(), updatedAt: dup.updatedAt.toISOString() });
});

type BookRecord = { title: string; authorName: string; genre?: string | null; tone?: string | null; amazonLink?: string | null; blurb?: string | null; targetAudience?: string | null; };

function generateContentForPlatform(book: BookRecord, platform: string, contentType: string) {
  const title = book.title;
  const author = book.authorName;
  const blurb = book.blurb || `This powerful book by ${author} will transform the way you see yourself and your calling.`;
  const audience = book.targetAudience || "readers";
  const link = book.amazonLink || "[link in bio]";

  const templates: Record<string, Record<string, { body: string; hashtags: string; cta: string; score: number; format: string }>> = {
    Instagram: {
      caption: {
        body: `There's a moment when everything clicks.\n\n"${title}" by ${author} is that moment in book form.\n\nIf you've been waiting for a sign — this is it. ${blurb}\n\nLink in bio to grab your copy.`,
        hashtags: `#${title.replace(/\s+/g, "")} #BooksByChristians #AuthorLife #ChristianBooks #Faith #BibleStudy #BookRecommendation #NewBook #MustRead`,
        cta: "Tap the link in bio to get your copy today.",
        score: 82,
        format: "carousel",
      },
      quote_graphic: {
        body: `"Your story is not a mistake — it is the very thing that will set someone else free." — ${author}, ${title}`,
        hashtags: `#${title.replace(/\s+/g, "")} #QuoteOfTheDay #FaithQuotes #Inspiration #ChristianAuthor`,
        cta: "Save this and share with someone who needs it.",
        score: 78,
        format: "quote_graphic",
      },
    },
    Facebook: {
      post: {
        body: `Exciting news for every ${audience} who has been longing for a book that truly speaks to where you are right now.\n\n"${title}" by ${author} is finally available — and early readers are already calling it life-changing.\n\n${blurb}\n\nPick up your copy here: ${link}`,
        hashtags: `#NewBook #${title.replace(/\s+/g, "")} #ChristianReads #BookClub`,
        cta: "Click the link to order your copy today.",
        score: 75,
        format: "text_post",
      },
      announcement: {
        body: `It's here! "${title}" by ${author} is officially available.\n\nThis is the book for every ${audience} who is ready for their next chapter. ${blurb}\n\nOrder now: ${link}`,
        hashtags: `#BookLaunch #NewRelease #${title.replace(/\s+/g, "")} #Faith`,
        cta: "Order now and share with your community.",
        score: 80,
        format: "text_post",
      },
    },
    LinkedIn: {
      post: {
        body: `I'm proud to announce that "${title}" is now available.\n\nThis book is for ${audience} who are ready to move from insight to impact. Over the course of writing it, I've come to believe that our stories — even the messy ones — are our greatest assets.\n\n${blurb}\n\nYou can find it here: ${link}\n\nThank you to everyone who made this possible. I'd be honored if you'd read it and share it with someone who needs it.`,
        hashtags: `#AuthorLife #NewBook #Leadership #PersonalDevelopment #${title.replace(/\s+/g, "")}`,
        cta: "Connect with me and let me know your thoughts after reading.",
        score: 85,
        format: "text_post",
      },
    },
    Threads: {
      post: {
        body: `Hot take: Your most painful chapters are your most powerful content.\n\nThat's the whole thesis of "${title}." And it might just change how you see everything.\n\nLink in bio if you want to read it.`,
        hashtags: `#${title.replace(/\s+/g, "")} #Books #Faith #AuthorLife`,
        cta: "Link in bio.",
        score: 76,
        format: "text_post",
      },
    },
    Pinterest: {
      post: {
        body: `Looking for your next must-read? "${title}" by ${author} is the book ${audience} can't put down. ${blurb}`,
        hashtags: `#BookRecommendation #ChristianBooks #BooksToRead #Faith #${title.replace(/\s+/g, "")} #ReadingList`,
        cta: "Click to order your copy.",
        score: 70,
        format: "story",
      },
    },
    "Twitter/X": {
      post: {
        body: `"${title}" is officially out. If you're a ${audience} who's tired of playing small, this book is for you. ${link}`,
        hashtags: `#NewBook #${title.replace(/\s+/g, "")} #Faith #MustRead`,
        cta: "Order your copy today.",
        score: 72,
        format: "text_post",
      },
    },
    TikTok: {
      script: {
        body: `[Hook] "I wrote this book because nobody told me the truth about what it actually takes to walk in your purpose."\n\n[Story] My name is ${author} and "${title}" is the book I wish I had when I was in the middle of my most painful season.\n\n[Value] In this book I share exactly how [core transformation] — step by step.\n\n[CTA] The link is in my bio. Grab your copy and let me know what you think in the comments.`,
        hashtags: `#BookTok #ChristianTikTok #AuthorLife #${title.replace(/\s+/g, "")} #FYP`,
        cta: "Link in bio.",
        score: 88,
        format: "reel",
      },
    },
    "YouTube Shorts": {
      script: {
        body: `[TITLE CARD: "${title}" by ${author}]\n\nVO: "There's a book that everyone in the ${audience} community is talking about right now."\n\n[Show book cover]\n\nVO: "${blurb}"\n\n[Cut to testimonial-style clip or quote]\n\nVO: "Get your copy at the link below."\n\n[End card with link: ${link}]`,
        hashtags: `#YouTubeShorts #BookRecommendation #${title.replace(/\s+/g, "")} #ChristianContent`,
        cta: "Link below.",
        score: 84,
        format: "short_form_video",
      },
    },
  };

  const platformTemplates = templates[platform];
  if (!platformTemplates) {
    return {
      body: `Check out "${title}" by ${author} — now available! ${blurb} Order here: ${link}`,
      hashtags: `#${title.replace(/\s+/g, "")} #NewBook #MustRead`,
      cta: "Order your copy today.",
      score: 65,
      format: "text_post",
    };
  }

  const template = platformTemplates[contentType] || Object.values(platformTemplates)[0];
  return template;
}

export default router;
