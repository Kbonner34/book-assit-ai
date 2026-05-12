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

  const { contentTypes, platforms, calendarDays, topic, category, contentMode } = parsed.data;
  const selectedPlatforms = platforms && platforms.length > 0 ? platforms : PLATFORMS.slice(0, 4);
  const days = calendarDays ?? 30;
  const effectiveMode = contentMode || book.contentMode || "faith_based";
  const effectiveTopic = topic || undefined;

  const generated: typeof contentItemsTable.$inferSelect[] = [];
  let variantSeed = 0;

  for (const platform of selectedPlatforms) {
    for (const contentType of contentTypes) {
      const content = generateContent(book, platform, contentType, variantSeed++, effectiveMode, effectiveTopic, category);
      if (!content) continue;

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

// ─── Generation Engine ───────────────────────────────────────────────────────

type BookRecord = {
  title: string; authorName: string; genre?: string | null; tone?: string | null;
  amazonLink?: string | null; blurb?: string | null; targetAudience?: string | null;
  keywords?: string | null; description?: string | null; campaignPhase?: string | null;
};

type GeneratedContent = { body: string; hashtags: string; cta: string; score: number; format: string };

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length];
}

function generateContent(
  book: BookRecord,
  platform: string,
  contentType: string,
  seed: number,
  mode: string,
  topic?: string,
  category?: string,
): GeneratedContent | null {
  const ctx = buildContext(book, mode, topic, category);
  const fn = GENERATORS[platform]?.[contentType] ?? GENERATORS["_default"]?.[contentType] ?? fallbackGenerator;
  return fn(ctx, seed);
}

interface ContentCtx {
  title: string; author: string; blurb: string; audience: string; link: string;
  genre: string; tone: string; keywords: string[]; topic?: string; category?: string;
  mode: string; phase: string; description: string;
}

function buildContext(book: BookRecord, mode: string, topic?: string, category?: string): ContentCtx {
  const keywords = (book.keywords ?? "").split(/[,\s]+/).filter(Boolean);
  return {
    title: book.title,
    author: book.authorName,
    blurb: book.blurb || `${book.title} by ${book.authorName} is a must-read for ${book.targetAudience || "readers"} ready for their next step.`,
    audience: book.targetAudience || "readers",
    link: book.amazonLink || "[link in bio]",
    genre: book.genre || "Nonfiction",
    tone: book.tone || "Conversational",
    keywords,
    topic,
    category,
    mode,
    phase: book.campaignPhase || "published",
    description: book.description || book.blurb || "",
  };
}

// ─── Platform × Type generators ─────────────────────────────────────────────

const GENERATORS: Record<string, Record<string, (ctx: ContentCtx, seed: number) => GeneratedContent>> = {

  Instagram: {
    caption: (ctx, seed) => {
      const topicLine = ctx.topic ? `Today's thought: ${ctx.topic}.` : "";
      const variants = [
        `${topicLine}\n\nEvery reader has that one book that shifts the way they see everything. For a lot of people, "${ctx.title}" is that book.\n\n${ctx.blurb}\n\n${ctx.link}`,
        `${topicLine ? topicLine + "\n\n" : ""}Here's what most ${ctx.audience} don't realize:\n\nThe thing holding you back isn't a lack of information. It's a missing perspective.\n\n"${ctx.title}" gives you that perspective — in a way that actually sticks.\n\nLink in bio.`,
        `Something ${ctx.author} shares in "${ctx.title}" has been sitting with me all week:\n\n${ctx.blurb}\n\nIf that resonates, this book was written for you.`,
        `${ctx.topic ? `"${ctx.topic}" — this theme runs all through "${ctx.title}".\n\n` : ""}Not a book for the comfortable. A book for the honest.\n\n"${ctx.title}" meets you where you actually are — not where you wish you were.\n\nGrab it at the link in bio.`,
      ];
      const tags = buildTags(ctx, ["BookstagramDaily", "CurrentlyReading", "ReadersOfInstagram", "AuthorLife"]);
      return { body: pick(variants, seed), hashtags: tags, cta: "Tap link in bio to order.", score: 82, format: "carousel" };
    },

    quote_graphic: (ctx, seed) => {
      const faithQuotes = [
        `"Your most painful chapter may be someone else's most needed map." — ${ctx.author}, ${ctx.title}`,
        `"The version of you that hesitates is not the version of you that was meant to lead." — ${ctx.author}, ${ctx.title}`,
        `"Stop waiting to feel ready. The readiness comes after the step, not before." — ${ctx.author}, ${ctx.title}`,
        `"Your story doesn't disqualify you — it qualifies you for exactly this." — ${ctx.author}, ${ctx.title}`,
      ];
      const generalQuotes = [
        `"The best writing doesn't inform — it transforms." — ${ctx.author}, ${ctx.title}`,
        `"Every reader who finds your book finds a part of themselves they've been looking for." — ${ctx.author}, ${ctx.title}`,
        `"Clarity doesn't come from thinking harder. It comes from writing it down." — ${ctx.author}, ${ctx.title}`,
        `"The gap between where you are and where you want to be is usually smaller than you think." — ${ctx.author}, ${ctx.title}`,
      ];
      const quotes = ctx.mode === "faith_based" ? faithQuotes : generalQuotes;
      const body = ctx.topic ? `"${ctx.topic}" — from ${ctx.title} by ${ctx.author}` : pick(quotes, seed);
      return {
        body,
        hashtags: buildTags(ctx, ["QuoteOfTheDay", "BookQuotes", "Inspiration", "AuthorQuote"]),
        cta: "Save this and share it with someone who needs it.",
        score: 78, format: "quote_graphic",
      };
    },

    teaching_point: (ctx, seed) => {
      const topic = ctx.topic || "what it really means to write from your authentic experience";
      const variants = [
        `A teaching from "${ctx.title}" on ${topic}:\n\n${ctx.blurb}\n\nWhat this means practically: stop waiting until you feel like an expert. The people who need your voice don't need an expert — they need someone who's been through it.\n\nSave this post if it hit home.`,
        `Most ${ctx.audience} struggle with ${topic}.\n\nIn "${ctx.title}", ${ctx.author} breaks this down into something actionable:\n\n→ Step 1: Identify the real obstacle\n→ Step 2: Name it accurately\n→ Step 3: Choose the next smallest move\n\nThe full framework is in the book. Link in bio.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["TeachingMoment", "LessonsLearned", "BookWisdom"]), cta: "Try this today and tell me how it goes in the comments.", score: 84, format: "carousel" };
    },

    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "the moment you knew something had to change";
      const variants = [
        `Quick question for every ${ctx.audience} in my community:\n\nWhen did you first realize ${topic}?\n\nDrop your answer in the comments. I read every one. And if this resonates, "${ctx.title}" was written with exactly this in mind.`,
        `I've been asking readers this question since "${ctx.title}" launched:\n\n"What's the one thing you wish someone had told you earlier about ${topic}?"\n\nThe answers have been incredible. What's yours?`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["ReaderCommunity", "AuthorQ", "BookDiscussion"]), cta: "Comment below — I want to hear your story.", score: 80, format: "text_post" };
    },

    behind_the_book: (ctx, seed) => {
      const variants = [
        `The real reason I wrote "${ctx.title}":\n\nIt wasn't a plan. It was a necessity.\n\nI kept meeting ${ctx.audience} who had the same ache — the same question — and no map to answer it. ${ctx.blurb}\n\nThat's the book I wish someone had handed me. So I wrote it.`,
        `Before "${ctx.title}" became a book, it was a pile of journal entries I never planned to share.\n\nThe decision to turn it into something others could read was the scariest and most important creative decision I've made.\n\nWhy? Because I knew every word would be judged. And I wrote it anyway.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BehindTheBook", "AuthorStory", "WritingProcess"]), cta: "Tell me in the comments: what made you pick up this book?", score: 86, format: "text_post" };
    },

    storytelling: (ctx, seed) => {
      const topic = ctx.topic || "the turning point that changed everything";
      const variants = [
        `Let me tell you about ${topic}.\n\nIt started with a small decision that I almost didn't make. The kind that looks unimportant from the outside but shifts everything on the inside.\n\nThat moment became a chapter in "${ctx.title}" — and probably the one readers say they highlighted the most.\n\n${ctx.link}`,
        `There's a story in "${ctx.title}" that I almost cut.\n\nIt felt too personal. Too raw.\n\nMy editor said: "That's the chapter people will remember."\n\nShe was right. ${ctx.blurb}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Storytelling", "AuthorLife", "TrueStory"]), cta: "The full story is in the book.", score: 88, format: "text_post" };
    },

    evergreen: (ctx, seed) => {
      const variants = [
        `Looking for a book you'll actually finish — and feel something after?\n\n"${ctx.title}" consistently ranks as one of the most impactful books for ${ctx.audience}.\n\n${ctx.blurb}\n\nGet it at ${ctx.link}`,
        `Still recommending "${ctx.title}" to every ${ctx.audience} I meet.\n\n${ctx.blurb}\n\nBecause some books don't have an expiration date.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookRecommendation", "MustRead", "EvergreenContent"]), cta: "Order your copy today.", score: 75, format: "text_post" };
    },

    announcement: (ctx, _seed) => ({
      body: `"${ctx.title}" is available now.\n\n${ctx.blurb}\n\nFor every ${ctx.audience} who has been waiting for a book written specifically about where you are right now — this is it.\n\nGet your copy: ${ctx.link}`,
      hashtags: buildTags(ctx, ["NewRelease", "BookLaunch", "Available Now"]),
      cta: "Order now and tag a friend who needs this book.",
      score: 80, format: "text_post",
    }),
  },

  Facebook: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the questions you've been carrying for years";
      const variants = [
        `I want to share something with this community that I think you need to hear today.\n\n"${ctx.title}" isn't about having all the answers. It's about ${topic}.\n\n${ctx.blurb}\n\nIf this lands for you, I'd be grateful if you'd share it with someone who needs it.\n\nOrder here: ${ctx.link}`,
        `You don't have to have it all figured out before you move forward.\n\nThat's the heart of "${ctx.title}" — a book for ${ctx.audience} who are tired of waiting for perfect conditions.\n\n${ctx.blurb}\n\n${ctx.link}`,
        `Sharing this with my Facebook community because I know some of you are exactly where this book is written for.\n\n"${ctx.title}" by ${ctx.author} — get it here: ${ctx.link}\n\n${ctx.blurb}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["FacebookReads", "BookClub", "MustRead"]), cta: "Click to order.", score: 76, format: "text_post" };
    },

    teaching_point: (ctx, seed) => {
      const topic = ctx.topic || "building a sustainable creative practice";
      return {
        body: `A lesson from "${ctx.title}" that changed how I think about ${topic}:\n\n${ctx.blurb}\n\nThe practical application:\n1. Identify one pattern that's keeping you stuck\n2. Name it without judgment\n3. Choose one small action you can take today\n\nIf this was helpful, share it with a ${ctx.audience} in your network.`,
        hashtags: buildTags(ctx, ["FacebookLearning", "BookWisdom", "PracticalAdvice"]),
        cta: "Share this with someone who needs it.",
        score: 79, format: "text_post",
      };
    },

    announcement: (ctx, _seed) => ({
      body: `The news is out — "${ctx.title}" is officially here.\n\n${ctx.blurb}\n\nFor every ${ctx.audience} who has been waiting for a book that really gets where you are: this is it.\n\nOrder now: ${ctx.link}`,
      hashtags: buildTags(ctx, ["BookLaunch", "NewBook", "AvailableNow"]),
      cta: "Order now and share with your community.",
      score: 81, format: "text_post",
    }),

    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "the season you're in right now";
      return {
        body: `I want to hear from you.\n\nIf you've read "${ctx.title}", what chapter or idea stayed with you most?\n\nAnd if you haven't picked it up yet — what's a question you're carrying about ${topic}?\n\nDrop it in the comments. I'm listening.`,
        hashtags: buildTags(ctx, ["ReaderConversation", "BookDiscussion", "AuthorConnect"]),
        cta: "Leave your thoughts below — I respond to every comment.",
        score: 82, format: "text_post",
      };
    },
  },

  LinkedIn: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the intersection of lived experience and professional growth";
      const variants = [
        `Writing "${ctx.title}" taught me something I didn't expect:\n\nThe most valuable thing I had to offer wasn't expertise — it was honesty.\n\n${ctx.blurb}\n\nFor ${ctx.audience} navigating ${topic}: this book was written for you.\n\n${ctx.link}`,
        `What separates authors who make an impact from those who get lost in the noise?\n\nIt's not platform size. It's not credentials.\n\nIt's the willingness to write the true thing, not the safe thing.\n\nThat conviction is at the core of "${ctx.title}."\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Leadership", "PersonalDevelopment", "AuthorLife", "BookRecommendation"]), cta: "Connect with me and share your thoughts after reading.", score: 86, format: "text_post" };
    },

    teaching_point: (ctx, _seed) => ({
      body: `3 lessons from "${ctx.title}" that apply directly to professional growth:\n\n1. Your most unconventional experience is your most compelling differentiator\n2. Clarity is a discipline, not a gift — it requires dedicated practice\n3. The gap between knowing and doing is closed by accountability, not information\n\n${ctx.blurb}\n\nWhich of these hits closest to home? I'd love to hear your perspective in the comments.`,
      hashtags: buildTags(ctx, ["ProfessionalDevelopment", "Leadership", "CareerGrowth", "BusinessBooks"]),
      cta: "Save this post and share the lesson that resonated most.",
      score: 90, format: "text_post",
    }),

    behind_the_book: (ctx, _seed) => ({
      body: `I want to be transparent about what writing "${ctx.title}" actually cost me.\n\nIt required me to revisit experiences I had carefully filed away. It asked me to be public about things I had previously kept private.\n\nThe result is a book that I believe is genuinely useful for ${ctx.audience}.\n\n${ctx.blurb}\n\nIf it sounds like your kind of reading, I'd be honored to have you pick it up. ${ctx.link}`,
      hashtags: buildTags(ctx, ["AuthorStory", "BehindTheBook", "TransparentLeadership"]),
      cta: "Follow me for more about the writing process and the ideas behind this book.",
      score: 88, format: "text_post",
    }),
  },

  Threads: {
    post: (ctx, seed) => {
      const variants = [
        `Hot take: the books that feel the most personal are usually the most universal.\n\n"${ctx.title}" started as my most private story. It's become the one readers say they couldn't put down.\n\nlink in bio`,
        `${ctx.topic ? `"${ctx.topic}" — ` : ""}the whole premise of "${ctx.title}" is that your real experience is your best credential.\n\nStrange how that's also the thing most ${ctx.audience} are most afraid to lean into.`,
        `Nobody talks about the part where you finish writing your book and realize it's actually about something completely different than you planned.\n\nThat happened with "${ctx.title}." The book I ended up writing was better than the one I set out to write.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Books", "AuthorLife", "ThreadsTalk"]), cta: "Link in bio.", score: 77, format: "text_post" };
    },

    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "something that changed your perspective this year";
      return {
        body: `Real question for ${ctx.audience} on here:\n\nWhat's ${topic}?\n\nAsking because it's a theme in "${ctx.title}" that I'd love to discuss with actual people instead of just talking at you.`,
        hashtags: buildTags(ctx, ["Threads", "ReaderQ", "Books"]),
        cta: "Reply below — I actually read them.",
        score: 79, format: "text_post",
      };
    },
  },

  "Twitter/X": {
    post: (ctx, seed) => {
      const variants = [
        `Most ${ctx.audience} have the experience. They just haven't learned how to make it work for them.\n\n"${ctx.title}" changes that. ${ctx.link}`,
        `${ctx.topic ? `"${ctx.topic}" ` : ""}The shortest summary of "${ctx.title}" I can give:\n\nStop underestimating what you've already been through.\n\n${ctx.link}`,
        `"${ctx.title}" isn't for people who have it figured out.\n\nIt's for people who are honest enough to admit they don't — and ready to move anyway.\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Books", "MustRead", "AuthorLife"]), cta: "Order your copy.", score: 73, format: "text_post" };
    },

    quote_graphic: (ctx, seed) => {
      const body = ctx.topic
        ? `"${ctx.topic}" — ${ctx.author}`
        : pick([
          `"The door you're afraid to open is usually the door that leads to everything." — ${ctx.author}`,
          `"Your story has more readers than you think." — ${ctx.author}`,
          `"Expertise is overrated. Honesty is what moves people." — ${ctx.author}`,
        ], seed);
      return { body, hashtags: buildTags(ctx, ["QuoteOfDay", "BookQuote", "AuthorQuote"]), cta: "Repost if this landed.", score: 74, format: "quote_graphic" };
    },
  },

  TikTok: {
    script: (ctx, seed) => {
      const topic = ctx.topic || "the truth about what it actually takes to walk in your calling";
      const variants = [
        `[Hook — say this to camera]\n"I wrote this book because no one told me ${topic}."\n\n[Story]\nMy name is ${ctx.author}. "${ctx.title}" took me [X] years to write — not because I lacked the words, but because I wasn't sure the world was ready.\n\nIt is.\n\n[Value]\nIn this book, I break down exactly how ${ctx.audience} can [key transformation from blurb] — without the usual noise.\n\n[CTA]\nLink in bio. Come get it.`,
        `[Hook]\nStop scrolling. If you're a ${ctx.audience}, this book is about ${topic}.\n\n[Build]\n"${ctx.title}" isn't a theory book. It's field notes.\n\n${ctx.blurb}\n\n[Close]\nGrab your copy — link is in the bio.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookTok", "AuthorTikTok", "FYP", "MustReadBooks"]), cta: "Link in bio.", score: 89, format: "reel" };
    },

    storytelling: (ctx, _seed) => ({
      body: `[Hook — say to camera, fast energy]\n"The chapter that almost didn't make it into '${ctx.title}'."\n\n[Story]\nI wrote it, deleted it, rewrote it three times.\n\nIt felt too honest. Too exposed.\n\nMy editor said keep it. I'm glad I listened.\n\n[Reveal]\n${ctx.blurb}\n\n[CTA]\nIf you want to read the chapter that almost didn't exist — link in bio.`,
      hashtags: buildTags(ctx, ["BookTok", "AuthorStory", "StoryTime", "FYP"]),
      cta: "Link in bio.",
      score: 91, format: "reel",
    }),
  },

  "YouTube Shorts": {
    script: (ctx, seed) => {
      const topic = ctx.topic || `what ${ctx.audience} need to hear right now`;
      return {
        body: `[TITLE CARD: "${ctx.title}"]\n\nVO: "${ctx.author} wrote this book for ${topic}."\n\n[B-roll or cover graphic]\n\nVO: "${ctx.blurb}"\n\n[Cut to testimonial format]\n\nVO: "If you're a ${ctx.audience} who's been waiting for the book that finally speaks your language — this is it."\n\n[End card]\n\nVO: "Order '${ctx.title}' at the link below."\n\n[Lower third: ${ctx.link}]`,
        hashtags: buildTags(ctx, ["YouTubeShorts", "BookRecommendation", "MustRead", "AuthorContent"]),
        cta: "Link below.",
        score: 85, format: "short_form_video",
      };
    },
  },

  Pinterest: {
    post: (ctx, seed) => {
      const variants = [
        `Looking for your next powerful read? "${ctx.title}" by ${ctx.author} is the book ${ctx.audience} can't stop recommending.\n\n${ctx.blurb}\n\nAdd it to your reading list.`,
        `Books that change how you think: "${ctx.title}" by ${ctx.author}.\n\n${ctx.genre} | For ${ctx.audience}\n\n${ctx.blurb}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookRecommendation", "ReadingList", "BooksToRead", "MustRead"]), cta: "Save and read this one.", score: 71, format: "pin" };
    },
  },

  _default: {
    newsletter: (ctx, seed) => {
      const topic = ctx.topic || "the thing readers tell me they needed most";
      const variants = [
        `Subject: ${ctx.topic || `A chapter from "${ctx.title}" that might help`}\n\nHey,\n\nI want to share something with you this week from "${ctx.title}" — specifically about ${topic}.\n\n${ctx.blurb}\n\nI think this matters because [brief personal connection]. And I wrote about it in depth in the book.\n\nIf you'd like to read more: ${ctx.link}\n\nUntil next time,\n${ctx.author}`,
        `Subject: What I've learned about ${topic}\n\nFriend,\n\nI don't send these emails often, but when I do it's because I have something worth saying.\n\nThis week, it's about ${topic} — and it's a theme I spent considerable time on in "${ctx.title}."\n\n${ctx.blurb}\n\nMore here: ${ctx.link}\n\n${ctx.author}`,
      ];
      return { body: pick(variants, seed), hashtags: "", cta: "Reply and tell me your thoughts — I read every response.", score: 83, format: "email" };
    },

    blog_post: (ctx, seed) => {
      const topic = ctx.topic || `What Every ${ctx.audience} Needs to Know About Their Next Chapter`;
      const kwLine = ctx.keywords.slice(0, 3).join(", ");
      return {
        body: `TITLE: ${topic}\n\nSEO TITLE: ${topic} | Insights from "${ctx.title}"\n\nMETA DESCRIPTION: ${ctx.author} shares practical wisdom on ${topic} — drawn directly from the pages of "${ctx.title}."\n\nINTRO:\nThere's a conversation happening in the ${ctx.audience} community that rarely gets spoken out loud. It's about ${topic} — and why so many people in this space feel stuck, unclear, or secretly afraid they're behind.\n\nThis post is my attempt to speak plainly about it.\n\n---\n\nSECTION 1: What most people get wrong\n${ctx.blurb}\n\n---\n\nSECTION 2: What the research (and my readers) actually say\nAcross hundreds of conversations with readers of "${ctx.title}", a pattern has emerged: the people who break through aren't the most talented — they're the most honest. They're willing to name the gap between where they are and where they want to be, without dressing it up.\n\n---\n\nSECTION 3: The practical shift\nHere's what I'd encourage you to try this week:\n→ Name the specific area where you feel most stuck\n→ Identify one assumption you've been making that might be wrong\n→ Take the smallest possible action in a new direction\n\n---\n\nKEY TAKEAWAY:\nThe path forward rarely looks like you imagined. But it starts with the question you've been avoiding.\n\n---\n\nCTA:\nIf this post resonated, "${ctx.title}" goes much deeper. You can order your copy at ${ctx.link}.\n\nRELATED BOOK TIE-IN:\nChapter [X] of "${ctx.title}" covers this in detail — with stories, frameworks, and specific guidance for ${ctx.audience}.\n\nSOCIAL CAPTION VERSION:\nI wrote a full blog post on ${topic}. Link in bio.\n\nKEYWORDS: ${kwLine || ctx.audience + ", " + ctx.genre}`,
        hashtags: buildTags(ctx, ["BlogPost", "AuthorBlog", "BookContent"]),
        cta: `Read the full post and order "${ctx.title}" at ${ctx.link}`,
        score: 87, format: "blog",
      };
    },

    carousel_outline: (ctx, seed) => {
      const topic = ctx.topic || `the key lessons in "${ctx.title}"`;
      return {
        body: `CAROUSEL: ${topic}\n\nSlide 1 (Cover):\nTitle: "${topic}"\nSubtitle: From "${ctx.title}" by ${ctx.author}\n\nSlide 2:\nThe Problem\n"Most ${ctx.audience} struggle with this — and don't realize why."\n[short hook line from blurb]\n\nSlide 3:\nLesson 1\n[Insert first key principle from ${ctx.genre} perspective]\n\nSlide 4:\nLesson 2\n[Insert second key principle — practical, actionable]\n\nSlide 5:\nLesson 3\n[Insert third key principle — the unexpected truth]\n\nSlide 6:\nThe Takeaway\n"${ctx.blurb}"\n\nSlide 7 (CTA):\nGet the full story.\nOrder "${ctx.title}" at ${ctx.link}`,
        hashtags: buildTags(ctx, ["Carousel", "BookContent", "AuthorTips"]),
        cta: "Save this carousel and share with someone who needs it.",
        score: 81, format: "carousel",
      };
    },

    evergreen: (ctx, seed) => {
      const variants = [
        `Still recommending "${ctx.title}" to every ${ctx.audience} I meet.\n\n${ctx.blurb}\n\nGet your copy: ${ctx.link}`,
        `Some books are for a moment. Some are for a season. "${ctx.title}" is one of those rare ones that stays with you.\n\n${ctx.blurb}\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["EvergreenContent", "BookRecommendation", "MustRead"]), cta: "Order your copy today.", score: 74, format: "text_post" };
    },
  },
};

function fallbackGenerator(ctx: ContentCtx, _seed: number): GeneratedContent {
  return {
    body: `"${ctx.title}" by ${ctx.author} — for every ${ctx.audience} ready for what's next.\n\n${ctx.blurb}\n\nOrder here: ${ctx.link}`,
    hashtags: buildTags(ctx, ["MustRead", "BookRecommendation"]),
    cta: "Order your copy today.",
    score: 65, format: "text_post",
  };
}

function buildTags(ctx: ContentCtx, extras: string[]): string {
  const base = ctx.mode === "faith_based"
    ? ["Faith", "ChristianAuthor", "ChristianBooks"]
    : ["AuthorLife", "BookMarketing", "IndieAuthor"];
  const titleTag = ctx.title.replace(/[^a-zA-Z0-9]/g, "");
  return ["#" + titleTag, ...base.map(t => "#" + t), ...extras.map(t => "#" + t)].slice(0, 9).join(" ");
}

export default router;
