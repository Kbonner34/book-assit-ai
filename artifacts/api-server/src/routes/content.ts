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

// ─── List content ─────────────────────────────────────────────────────────────
router.get("/books/:id/content", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));
  return res.json(items.map(toDto));
});

// ─── Content Memory ───────────────────────────────────────────────────────────
router.get("/books/:id/content/memory", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));

  // Aggregate platform usage
  const platformMap = new Map<string, number>();
  const typeMap = new Map<string, number>();
  const hooks: string[] = [];
  const ctaSet = new Set<string>();

  for (const item of items) {
    platformMap.set(item.platform, (platformMap.get(item.platform) ?? 0) + 1);
    typeMap.set(item.contentType, (typeMap.get(item.contentType) ?? 0) + 1);

    const firstLine = item.content.split("\n").find(l => l.trim().length > 10 && !l.startsWith("Platform:") && !l.startsWith("Type:"));
    if (firstLine) hooks.push(firstLine.trim().slice(0, 120));

    if (item.callToAction) ctaSet.add(item.callToAction.trim().slice(0, 80));
  }

  const recentHooks = [...new Set(hooks)].slice(-10).reverse();
  const usedCtAs = [...ctaSet].slice(0, 10);

  // Extract topics from content pieces
  const topicPatterns = [/Today['']s (?:thought|focus|theme): ([^.]+)/i, /On ([^:]+):/i, /this week we['']re focusing on ([^.—]+)/i];
  const topicSet = new Set<string>();
  for (const item of items) {
    for (const pat of topicPatterns) {
      const m = item.content.match(pat);
      if (m?.[1]) topicSet.add(m[1].trim().slice(0, 80));
    }
  }

  return res.json({
    totalGenerated: items.length,
    totalApproved: items.filter(i => i.isApproved).length,
    totalPublished: items.filter(i => i.isPublished).length,
    usedPlatforms: [...platformMap.entries()].map(([platform, count]) => ({ platform, count })).sort((a, b) => b.count - a.count),
    usedTypes: [...typeMap.entries()].map(([contentType, count]) => ({ contentType, count })).sort((a, b) => b.count - a.count),
    recentHooks,
    recentTopics: [...topicSet].slice(0, 8),
    usedCtAs,
  });
});

// ─── Generate content ─────────────────────────────────────────────────────────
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

  // Load existing content count to advance variant seed (avoids repetition)
  const [{ count: existingCount }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(contentItemsTable)
    .where(eq(contentItemsTable.bookId, id));

  const generated: typeof contentItemsTable.$inferSelect[] = [];
  let variantSeed = Number(existingCount) + Math.floor(Math.random() * 37);

  for (const platform of selectedPlatforms) {
    for (const contentType of contentTypes) {
      const content = generateContent(book, platform, contentType, variantSeed++, effectiveMode, effectiveTopic, category);
      if (!content) continue;

      const daysOffset = Math.floor(Math.random() * days);
      const calDate = new Date();
      calDate.setDate(calDate.getDate() + daysOffset);
      const calendarDateStr = calDate.toISOString().split("T")[0];

      const [item] = await db.insert(contentItemsTable).values({
        bookId: id,
        contentType,
        platform,
        content: applyBrandVoice(content.body, book.brandVoice, book.brandVoiceCustomInstructions),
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

  return res.json(generated.map(toDto));
});

// ─── Repurpose a blog post ────────────────────────────────────────────────────
router.post("/content/:id/repurpose", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const blogContent = item.content;
  const effectiveMode = book.contentMode || "faith_based";

  // Extract title from blog
  const titleMatch = blogContent.match(/^TITLE:\s*(.+)$/m);
  const blogTitle = titleMatch?.[1]?.trim() || book.title;

  // Extract CTAs and body snippets from blog
  const bodyMatch = blogContent.match(/INTRO:\n([\s\S]*?)(?:\n---|\n\n---)/);
  const blogIntro = bodyMatch?.[1]?.trim() || book.blurb || "";

  const ctx = buildContext(book, effectiveMode, blogTitle);
  const repurposed: typeof contentItemsTable.$inferSelect[] = [];

  let seed = 100 + Math.floor(Math.random() * 50);
  const now = new Date();

  const calDate = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toISOString().split("T")[0];
  };

  // 10 social posts across platforms
  const socialPlatforms = ["Instagram", "Facebook", "LinkedIn", "Twitter/X", "Threads", "TikTok", "Pinterest", "Instagram", "Facebook", "LinkedIn"];
  const socialTypes = ["caption", "post", "storytelling", "reader_reflection", "teaching_point", "behind_the_book", "evergreen", "storytelling", "post", "teaching_point"];
  for (let i = 0; i < 10; i++) {
    const platform = socialPlatforms[i];
    const contentType = socialTypes[i];
    const gen = generateContent(book, platform, contentType, seed++, effectiveMode, blogTitle);
    if (!gen) continue;
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType, platform,
      content: applyBrandVoice(`[Repurposed from blog: "${blogTitle}"]\n\n${gen.body}`, book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: gen.hashtags, callToAction: gen.cta, score: gen.score,
      recommendedFormat: gen.format, calendarDate: calDate(i * 2), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 5 quote graphics
  const quoteGfxPlatforms = ["Instagram", "Facebook", "Pinterest", "Twitter/X", "LinkedIn"];
  for (let i = 0; i < 5; i++) {
    const gen = generateContent(book, quoteGfxPlatforms[i], "quote_graphic", seed++, effectiveMode, blogTitle);
    if (!gen) continue;
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "quote_graphic", platform: quoteGfxPlatforms[i],
      content: applyBrandVoice(gen.body, book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: gen.hashtags, callToAction: gen.cta, score: gen.score,
      recommendedFormat: "quote_graphic", calendarDate: calDate(3 + i), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 3 email/newsletter versions
  const emailSubjects = [
    `A post I just published: "${blogTitle}"`,
    `This week from ${book.authorName}: ${blogTitle}`,
    `For ${book.targetAudience || "you"} — ${blogTitle}`,
  ];
  for (let i = 0; i < 3; i++) {
    const emailBody = `Subject: ${emailSubjects[i]}\n\nHey,\n\nI just published a new post that I think you'll find valuable.\n\nTitle: "${blogTitle}"\n\n${blogIntro}\n\nRead the full post here: ${book.amazonLink || "[link]"}\n\nI'd love to hear your thoughts — just reply to this email.\n\n${book.authorName}`;
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "newsletter", platform: "Email",
      content: applyBrandVoice(emailBody, book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: "", callToAction: "Reply and let me know what resonated.",
      score: 82, recommendedFormat: "email", calendarDate: calDate(7 + i * 3), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 3 short video scripts
  const scriptVariants = [
    `[Hook — say to camera]\n"${blogTitle.slice(0, 60)}…"\n\n[Value]\nIn this short video I want to share the 3 key points from my latest post:\n\n1. ${blogIntro.split(".")[0] || "Point one"}\n2. The part that most people overlook\n3. What you can apply today\n\n[CTA]\nFull post is linked in bio. Drop a comment if this helped.`,
    `[Hook]\nI wrote a blog post on "${blogTitle}" and this one thing surprised me:\n\n[Reveal]\n${blogIntro.split(".")[0] || "The insight"}\n\n[Bridge to book]\nThis actually connects directly to what I cover in "${book.title}"\n\n[CTA]\nLink in bio to read the full post and grab the book.`,
    `[Talking head — calm, direct]\n"If you're a ${book.targetAudience || "reader"}, this post is for you."\n\nTitle: "${blogTitle}"\n\n[Quick points, text on screen]\n→ Point 1\n→ Point 2\n→ The practical takeaway\n\n[CTA]\nComment 'POST' and I'll send you the link.`,
  ];
  const scriptPlatforms = ["TikTok", "YouTube Shorts", "Instagram"];
  for (let i = 0; i < 3; i++) {
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "script", platform: scriptPlatforms[i],
      content: applyBrandVoice(scriptVariants[i], book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: `#${book.title.replace(/\s/g, "")} #${effectiveMode === "faith_based" ? "ChristianAuthor" : "AuthorLife"} #BookContent`,
      callToAction: "Link in bio.", score: 85,
      recommendedFormat: "reel", calendarDate: calDate(10 + i), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 3 carousel outlines
  const carouselVariants = [
    `CAROUSEL: Key Insights from "${blogTitle}"\n\nSlide 1: ${blogTitle}\nSubtitle: From ${book.authorName}\n\nSlide 2: The Problem\n${blogIntro.split(".")[0] || "The setup"}\n\nSlide 3: Insight #1\n[First key takeaway from the post]\n\nSlide 4: Insight #2\n[Second key takeaway]\n\nSlide 5: Insight #3\n[Third key takeaway]\n\nSlide 6: The Takeaway\n"${book.blurb || "Take this with you today."}\"\n\nSlide 7: CTA\nRead the full post at ${book.amazonLink || "[link in bio]"}`,
    `CAROUSEL: 5 Things from "${blogTitle}"\n\nSlide 1 (Cover): ${blogTitle}\n\nSlides 2-6: One insight per slide\n[Extract 5 direct quotes or points from the blog]\n\nSlide 7: Where to read more\n"${book.title}" is available now — ${book.amazonLink || "link in bio"}`,
    `CAROUSEL: Before vs After\n\nSlide 1: The misconception about ${blogTitle}\n\nSlide 2: What most people think\n[Common belief]\n\nSlide 3: What's actually true\n[Insight from blog]\n\nSlide 4: The difference this makes\n${blogIntro.split(".")[0] || "The real impact"}\n\nSlide 5: CTA\nSave this. Read the post. Share with someone who needs it.`,
  ];
  for (let i = 0; i < 3; i++) {
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "carousel_outline", platform: "Instagram",
      content: applyBrandVoice(carouselVariants[i], book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: `#${book.title.replace(/\s/g, "")} #Carousel #ContentCreator`,
      callToAction: "Save and share.", score: 83,
      recommendedFormat: "carousel", calendarDate: calDate(14 + i), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 3 reflection questions
  const reflectionVariants = [
    `REFLECTION POST based on: "${blogTitle}"\n\nHere's a question worth sitting with this week:\n\nWhat's one thing from this topic that you've known for a long time but haven't yet acted on?\n\nDrop your answer below — or just sit with it.\n\nFull post: ${book.amazonLink || "[link in bio]"}`,
    `After writing about "${blogTitle}", I keep coming back to this question:\n\nWhat would you do differently if you knew the outcome was guaranteed?\n\nSeriously — drop your answer in the comments. I'll respond to every one.`,
    `Three questions worth asking today — inspired by my latest post on ${blogTitle}:\n\n1. What's the real thing holding you back?\n2. What would this look like if it were easy?\n3. Who do you need to talk to about this?\n\nNo right answers. Just honest ones.`,
  ];
  const reflectionPlatforms = ["Instagram", "Facebook", "LinkedIn"];
  for (let i = 0; i < 3; i++) {
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "reader_reflection", platform: reflectionPlatforms[i],
      content: applyBrandVoice(reflectionVariants[i], book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: `#ReaderReflection #${book.title.replace(/\s/g, "")} #AuthorLife`,
      callToAction: "Drop your answer in the comments.", score: 78,
      recommendedFormat: "text_post", calendarDate: calDate(17 + i), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  // 1 devotional version (if faith-based)
  if (effectiveMode === "faith_based") {
    const SCRIPTURES = ["Proverbs 3:5-6", "Isaiah 43:19", "Jeremiah 29:11", "Philippians 4:13"];
    const scripture = SCRIPTURES[Math.floor(Math.random() * SCRIPTURES.length)];
    const devotionalContent = `DEVOTIONAL based on: "${blogTitle}"\n\nScripture: ${scripture}\n\nTeaching:\nIn this week's devotional, we explore the theme of "${blogTitle}" through a lens of faith.\n\n${blogIntro}\n\nGod's word speaks directly to this area of our lives. When we bring our ${book.targetAudience || "journey"} before Him, we find clarity that no strategy alone can provide.\n\nReflection Questions:\n1. How does ${blogTitle} apply to your current season?\n2. What is God inviting you to trust Him with in this area?\n3. Who in your community could you share this message with?\n\nPrayer:\nLord, as we wrestle with the themes in this post, give us wisdom and peace. Let Your truth guide our next steps. Amen.\n\nRead the full post: ${book.amazonLink || "[link in bio]"}`;
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType: "devotional", platform: "Email",
      content: applyBrandVoice(devotionalContent, book.brandVoice, book.brandVoiceCustomInstructions),
      hashtags: `#${book.title.replace(/\s/g, "")} #FaithAndPurpose #Devotional`,
      callToAction: "Share this with someone who needs it today.", score: 88,
      recommendedFormat: "devotional", calendarDate: calDate(21), isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  }

  return res.json(repurposed.map(toDto));
});

// ─── Update content ───────────────────────────────────────────────────────────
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
  return res.json(toDto(updated));
});

// ─── Delete content ───────────────────────────────────────────────────────────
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

// ─── Approve content ──────────────────────────────────────────────────────────
router.post("/content/:id/approve", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isApproved: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json(toDto(updated));
});

// ─── Mark published ───────────────────────────────────────────────────────────
router.post("/content/:id/mark-published", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isPublished: true, isApproved: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json(toDto(updated));
});

// ─── Duplicate content ────────────────────────────────────────────────────────
router.post("/content/:id/duplicate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
  if (!item) return res.status(404).json({ error: "Content not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, item.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [dup] = await db.insert(contentItemsTable).values({
    bookId: item.bookId, contentType: item.contentType, platform: item.platform,
    content: item.content, hashtags: item.hashtags, callToAction: item.callToAction,
    score: item.score, isApproved: false, isPublished: false,
    recommendedFormat: item.recommendedFormat, calendarDate: item.calendarDate,
  }).returning();

  return res.status(201).json(toDto(dup));
});

// ─── DTO helper ───────────────────────────────────────────────────────────────
function toDto(item: typeof contentItemsTable.$inferSelect) {
  return { ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
}

// ─── Brand voice modifier ─────────────────────────────────────────────────────
function applyBrandVoice(content: string, brandVoice?: string | null, customInstructions?: string | null): string {
  if (!brandVoice && !customInstructions) return content;

  const OPENERS: Record<string, string[]> = {
    "bold_and_direct": ["Let's be direct:", "Here's the truth:", "No fluff — just this:"],
    "warm_and_personal": ["I want to be honest with you:", "From my heart to yours:", "Something I've been thinking about:"],
    "inspirational": ["This one is for the brave ones:", "Today's reminder:", "Something worth holding onto:"],
    "teaching_focused": ["Here's a lesson worth keeping:", "Let me teach you something:", "This took me a long time to learn:"],
    "storytelling": ["Let me tell you a story:", "This started with a small moment:", "Here's how this actually happened:"],
    "devotional": ["Today's word is for someone:", "What the Spirit is saying:", "Here's what I keep coming back to:"],
    "professional": ["A note on professional growth:", "From my experience:", "Worth sharing with your network:"],
    "sales_focused": ["Here's what transforms results:", "The ROI of this is real:", "Don't miss this:"],
  };

  const voiceKey = (brandVoice || "").toLowerCase().replace(/\s+/g, "_");
  const openerList = OPENERS[voiceKey];

  if (openerList) {
    const opener = openerList[Math.floor(Math.random() * openerList.length)];
    // Prepend voice opener to content body (after any metadata lines)
    const lines = content.split("\n");
    const firstNonBlank = lines.findIndex(l => l.trim().length > 5 && !l.startsWith("Platform:") && !l.startsWith("Type:") && !l.startsWith("["));
    if (firstNonBlank >= 0) {
      lines.splice(firstNonBlank, 0, opener, "");
    }
    return lines.join("\n");
  }

  return content;
}

// ─── Generation Engine ────────────────────────────────────────────────────────

type BookRecord = {
  title: string; authorName: string; genre?: string | null; tone?: string | null;
  amazonLink?: string | null; blurb?: string | null; targetAudience?: string | null;
  keywords?: string | null; description?: string | null; campaignPhase?: string | null;
  brandVoice?: string | null;
};

type GeneratedContent = { body: string; hashtags: string; cta: string; score: number; format: string };

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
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
    title: book.title, author: book.authorName,
    blurb: book.blurb || `${book.title} by ${book.authorName} is a must-read for ${book.targetAudience || "readers"} ready for their next step.`,
    audience: book.targetAudience || "readers",
    link: book.amazonLink || "[link in bio]",
    genre: book.genre || "Nonfiction",
    tone: book.tone || "Conversational",
    keywords, topic, category, mode,
    phase: book.campaignPhase || "published",
    description: book.description || book.blurb || "",
  };
}

// ─── Platform generators ──────────────────────────────────────────────────────

const GENERATORS: Record<string, Record<string, (ctx: ContentCtx, seed: number) => GeneratedContent>> = {
  Instagram: {
    caption: (ctx, seed) => {
      const topicLine = ctx.topic ? `Today's thought: ${ctx.topic}.` : "";
      const variants = [
        `${topicLine}\n\nEvery reader has that one book that shifts the way they see everything. For a lot of people, "${ctx.title}" is that book.\n\n${ctx.blurb}\n\n${ctx.link}`,
        `${topicLine ? topicLine + "\n\n" : ""}Here's what most ${ctx.audience} don't realize:\n\nThe thing holding you back isn't a lack of information. It's a missing perspective.\n\n"${ctx.title}" gives you that perspective.\n\nLink in bio.`,
        `Something ${ctx.author} shares in "${ctx.title}" has been sitting with me all week:\n\n${ctx.blurb}\n\nIf that resonates, this book was written for you.`,
        `${ctx.topic ? `"${ctx.topic}" — this theme runs all through "${ctx.title}".\n\n` : ""}Not a book for the comfortable. A book for the honest.\n\nGrab it at the link in bio.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookstagramDaily", "CurrentlyReading", "ReadersOfInstagram"]), cta: "Tap link in bio to order.", score: 82, format: "carousel" };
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
      return { body, hashtags: buildTags(ctx, ["QuoteOfTheDay", "BookQuotes", "Inspiration"]), cta: "Save this and share it with someone who needs it.", score: 78, format: "quote_graphic" };
    },
    teaching_point: (ctx, seed) => {
      const topic = ctx.topic || "what it really means to write from your authentic experience";
      const variants = [
        `A teaching from "${ctx.title}" on ${topic}:\n\n${ctx.blurb}\n\nWhat this means practically: stop waiting until you feel like an expert. The people who need your voice don't need an expert — they need someone who's been through it.\n\nSave this post if it hit home.`,
        `Most ${ctx.audience} struggle with ${topic}.\n\nIn "${ctx.title}", ${ctx.author} breaks this down:\n\n→ Step 1: Identify the real obstacle\n→ Step 2: Name it accurately\n→ Step 3: Choose the next smallest move\n\nThe full framework is in the book. Link in bio.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["TeachingMoment", "LessonsLearned", "BookWisdom"]), cta: "Try this today and tell me how it goes in the comments.", score: 84, format: "carousel" };
    },
    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "the moment you knew something had to change";
      const variants = [
        `Quick question for every ${ctx.audience} in my community:\n\nWhen did you first realize ${topic}?\n\nDrop your answer in the comments. And if this resonates, "${ctx.title}" was written with exactly this in mind.`,
        `I've been asking readers this question:\n\n"What's the one thing you wish someone had told you earlier about ${topic}?"\n\nThe answers have been incredible. What's yours?`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["ReaderCommunity", "AuthorQ", "BookDiscussion"]), cta: "Comment below — I want to hear your story.", score: 80, format: "text_post" };
    },
    behind_the_book: (ctx, seed) => {
      const variants = [
        `The real reason I wrote "${ctx.title}":\n\nIt wasn't a plan. It was a necessity.\n\nI kept meeting ${ctx.audience} who had the same ache — and no map to answer it. ${ctx.blurb}\n\nThat's the book I wish someone had handed me. So I wrote it.`,
        `Before "${ctx.title}" became a book, it was a pile of journal entries I never planned to share.\n\nThe decision to turn it into something others could read was the scariest creative decision I've made.\n\nBecause I knew every word would be judged. And I wrote it anyway.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BehindTheBook", "AuthorStory", "WritingProcess"]), cta: "Tell me in the comments: what made you pick up this book?", score: 86, format: "text_post" };
    },
    storytelling: (ctx, seed) => {
      const topic = ctx.topic || "the turning point that changed everything";
      const variants = [
        `Let me tell you about ${topic}.\n\nIt started with a small decision I almost didn't make. The kind that looks unimportant from the outside but shifts everything on the inside.\n\nThat moment became a chapter in "${ctx.title}"\n\n${ctx.link}`,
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
      hashtags: buildTags(ctx, ["NewRelease", "BookLaunch", "AvailableNow"]),
      cta: "Order now and tag a friend who needs this book.", score: 80, format: "text_post",
    }),
  },

  Facebook: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the questions you've been carrying for years";
      const variants = [
        `I want to share something with this community today.\n\n"${ctx.title}" isn't about having all the answers. It's about ${topic}.\n\n${ctx.blurb}\n\nIf this lands for you, I'd be grateful if you'd share it.\n\nOrder here: ${ctx.link}`,
        `You don't have to have it all figured out before you move forward.\n\nThat's the heart of "${ctx.title}" — a book for ${ctx.audience} who are tired of waiting for perfect conditions.\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["FacebookReads", "BookClub"]), cta: "Click to order.", score: 76, format: "text_post" };
    },
    teaching_point: (ctx, seed) => {
      const topic = ctx.topic || "building a sustainable creative practice";
      return {
        body: `A lesson from "${ctx.title}" that changed how I think about ${topic}:\n\n${ctx.blurb}\n\nThe practical application:\n1. Identify one pattern that's keeping you stuck\n2. Name it without judgment\n3. Choose one small action today\n\nShare this with a ${ctx.audience} in your network.`,
        hashtags: buildTags(ctx, ["FacebookLearning", "BookWisdom"]),
        cta: "Share this with someone who needs it.", score: 79, format: "text_post",
      };
    },
    announcement: (ctx, _seed) => ({
      body: `"${ctx.title}" is officially here.\n\n${ctx.blurb}\n\nFor every ${ctx.audience} who has been waiting for a book that really gets where you are: this is it.\n\nOrder now: ${ctx.link}`,
      hashtags: buildTags(ctx, ["BookLaunch", "NewBook"]),
      cta: "Order now and share with your community.", score: 81, format: "text_post",
    }),
    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "the season you're in right now";
      return {
        body: `I want to hear from you.\n\nIf you've read "${ctx.title}", what stayed with you most?\n\nAnd if you haven't — what question are you carrying about ${topic}?\n\nDrop it in the comments. I'm listening.`,
        hashtags: buildTags(ctx, ["ReaderConversation", "AuthorConnect"]),
        cta: "Leave your thoughts below.", score: 82, format: "text_post",
      };
    },
    behind_the_book: (ctx, _seed) => ({
      body: `I want to be transparent about what writing "${ctx.title}" actually cost me.\n\nIt required me to revisit experiences I had carefully filed away. It asked me to be public about things I'd kept private.\n\n${ctx.blurb}\n\nIf it sounds like your kind of reading: ${ctx.link}`,
      hashtags: buildTags(ctx, ["AuthorStory", "BehindTheBook"]),
      cta: "Follow for more about the ideas behind this book.", score: 83, format: "text_post",
    }),
  },

  LinkedIn: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the intersection of lived experience and professional growth";
      const variants = [
        `Writing "${ctx.title}" taught me something I didn't expect:\n\nThe most valuable thing I had to offer wasn't expertise — it was honesty.\n\n${ctx.blurb}\n\nFor ${ctx.audience} navigating ${topic}: this book was written for you.\n\n${ctx.link}`,
        `What separates authors who make an impact from those who get lost in the noise?\n\nIt's not platform size. It's not credentials. It's the willingness to write the true thing.\n\nThat conviction is at the core of "${ctx.title}."\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Leadership", "PersonalDevelopment", "BookRecommendation"]), cta: "Connect with me and share your thoughts after reading.", score: 86, format: "text_post" };
    },
    teaching_point: (ctx, _seed) => ({
      body: `3 lessons from "${ctx.title}" that apply directly to professional growth:\n\n1. Your most unconventional experience is your most compelling differentiator\n2. Clarity is a discipline, not a gift — it requires dedicated practice\n3. The gap between knowing and doing is closed by accountability, not information\n\n${ctx.blurb}\n\nWhich of these hits closest to home?`,
      hashtags: buildTags(ctx, ["ProfessionalDevelopment", "Leadership", "BusinessBooks"]),
      cta: "Save this post and share the lesson that resonated most.", score: 90, format: "text_post",
    }),
    behind_the_book: (ctx, _seed) => ({
      body: `I want to be transparent about what writing "${ctx.title}" actually cost me.\n\nIt required me to revisit experiences I had carefully filed away and be public about things I had kept private.\n\nThe result is a book I believe is genuinely useful for ${ctx.audience}.\n\n${ctx.blurb}\n\n${ctx.link}`,
      hashtags: buildTags(ctx, ["AuthorStory", "TransparentLeadership"]),
      cta: "Follow for more about the writing process.", score: 88, format: "text_post",
    }),
  },

  Threads: {
    post: (ctx, seed) => {
      const variants = [
        `Hot take: the books that feel the most personal are usually the most universal.\n\n"${ctx.title}" started as my most private story. It's become the one readers say they couldn't put down.`,
        `${ctx.topic ? `"${ctx.topic}" — ` : ""}the whole premise of "${ctx.title}" is that your real experience is your best credential.\n\nStrange how that's also the thing most ${ctx.audience} are most afraid to lean into.`,
        `Nobody talks about the part where you finish writing your book and realize it's about something completely different than you planned.\n\nThat happened with "${ctx.title}." The book I ended up writing was better.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Books", "AuthorLife"]), cta: "Link in bio.", score: 77, format: "text_post" };
    },
    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "something that changed your perspective this year";
      return {
        body: `Real question for ${ctx.audience} on here:\n\nWhat's ${topic}?\n\nAsking because it's a theme in "${ctx.title}" that I'd love to discuss with actual people.`,
        hashtags: buildTags(ctx, ["Threads", "ReaderQ"]),
        cta: "Reply below — I actually read them.", score: 79, format: "text_post",
      };
    },
  },

  "Twitter/X": {
    post: (ctx, seed) => {
      const variants = [
        `Most ${ctx.audience} have the experience. They just haven't learned how to make it work for them.\n\n"${ctx.title}" changes that. ${ctx.link}`,
        `${ctx.topic ? `"${ctx.topic}" ` : ""}The shortest summary of "${ctx.title}":\n\nStop underestimating what you've already been through.\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["Books", "MustRead"]), cta: "Order your copy.", score: 73, format: "text_post" };
    },
    quote_graphic: (ctx, seed) => {
      const body = ctx.topic
        ? `"${ctx.topic}" — ${ctx.author}`
        : pick([
          `"The door you're afraid to open usually leads to everything." — ${ctx.author}`,
          `"Your story has more readers than you think." — ${ctx.author}`,
          `"Expertise is overrated. Honesty is what moves people." — ${ctx.author}`,
        ], seed);
      return { body, hashtags: buildTags(ctx, ["QuoteOfDay", "AuthorQuote"]), cta: "Repost if this landed.", score: 74, format: "quote_graphic" };
    },
  },

  TikTok: {
    script: (ctx, seed) => {
      const topic = ctx.topic || `the truth about what it actually takes to walk in your calling`;
      const variants = [
        `[Hook — say to camera]\n"I wrote this book because no one told me ${topic}."\n\n[Story]\nMy name is ${ctx.author}. "${ctx.title}" took me years to write — not because I lacked the words, but because I wasn't sure the world was ready.\n\nIt is.\n\n[Value]\n${ctx.blurb}\n\n[CTA]\nLink in bio.`,
        `[Hook]\nStop scrolling. If you're a ${ctx.audience}, this is about ${topic}.\n\n[Build]\n"${ctx.title}" isn't a theory book. It's field notes.\n\n${ctx.blurb}\n\n[Close]\nGrab your copy — link is in the bio.`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookTok", "AuthorTikTok", "FYP"]), cta: "Link in bio.", score: 89, format: "reel" };
    },
    storytelling: (ctx, _seed) => ({
      body: `[Hook — fast energy]\n"The chapter that almost didn't make it into '${ctx.title}'."\n\n[Story]\nI wrote it, deleted it, rewrote it three times. It felt too honest.\n\nMy editor said keep it. I'm glad I listened.\n\n[Reveal]\n${ctx.blurb}\n\n[CTA]\nLink in bio.`,
      hashtags: buildTags(ctx, ["BookTok", "AuthorStory", "FYP"]),
      cta: "Link in bio.", score: 91, format: "reel",
    }),
  },

  "YouTube Shorts": {
    script: (ctx, seed) => {
      const topic = ctx.topic || `what ${ctx.audience} need to hear right now`;
      return {
        body: `[TITLE CARD: "${ctx.title}"]\n\nVO: "${ctx.author} wrote this for ${topic}."\n\n[B-roll or cover graphic]\n\nVO: "${ctx.blurb}"\n\n[Cut to testimonial format]\n\nVO: "If you're a ${ctx.audience} who's been waiting for a book that speaks your language — this is it."\n\n[End card: ${ctx.link}]`,
        hashtags: buildTags(ctx, ["YouTubeShorts", "BookRecommendation", "MustRead"]),
        cta: "Link below.", score: 85, format: "short_form_video",
      };
    },
  },

  Pinterest: {
    post: (ctx, seed) => {
      const variants = [
        `Looking for your next powerful read? "${ctx.title}" by ${ctx.author} is the book ${ctx.audience} can't stop recommending.\n\n${ctx.blurb}`,
        `Books that change how you think: "${ctx.title}" by ${ctx.author}.\n\n${ctx.genre} | For ${ctx.audience}\n\n${ctx.blurb}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["BookRecommendation", "ReadingList", "BooksToRead"]), cta: "Save and read this one.", score: 71, format: "pin" };
    },
  },

  _default: {
    newsletter: (ctx, seed) => {
      const topic = ctx.topic || `the thing readers tell me they needed most`;
      const variants = [
        `Subject: ${ctx.topic || `A thought from "${ctx.title}"`}\n\nHey,\n\nI want to share something this week from "${ctx.title}" — specifically about ${topic}.\n\n${ctx.blurb}\n\nMore here: ${ctx.link}\n\nUntil next time,\n${ctx.author}`,
        `Subject: What I've learned about ${topic}\n\nFriend,\n\nThis week it's about ${topic} — a theme I spent considerable time on in "${ctx.title}."\n\n${ctx.blurb}\n\n${ctx.link}\n\n${ctx.author}`,
      ];
      return { body: pick(variants, seed), hashtags: "", cta: "Reply and tell me your thoughts.", score: 83, format: "email" };
    },
    blog_post: (ctx, seed) => {
      const topic = ctx.topic || `What Every ${ctx.audience} Needs to Know About Their Next Chapter`;
      const kwLine = ctx.keywords.slice(0, 3).join(", ");
      return {
        body: `TITLE: ${topic}\n\nSEO TITLE: ${topic} | Insights from "${ctx.title}"\n\nMETA DESCRIPTION: ${ctx.author} shares practical wisdom on ${topic} — drawn from the pages of "${ctx.title}."\n\nINTRO:\nThere's a conversation happening in the ${ctx.audience} community that rarely gets spoken out loud. It's about ${topic} — and why so many people feel stuck, unclear, or secretly afraid they're behind.\n\nThis post is my attempt to speak plainly about it.\n\n---\n\nSECTION 1: What most people get wrong\n${ctx.blurb}\n\n---\n\nSECTION 2: What the research (and my readers) actually say\nAcross hundreds of conversations with readers of "${ctx.title}", a pattern has emerged: the people who break through aren't the most talented — they're the most honest.\n\n---\n\nSECTION 3: The practical shift\nHere's what I'd encourage you to try this week:\n→ Name the specific area where you feel most stuck\n→ Identify one assumption you've been making that might be wrong\n→ Take the smallest possible action in a new direction\n\n---\n\nKEY TAKEAWAY:\nThe path forward rarely looks like you imagined. But it starts with the question you've been avoiding.\n\n---\n\nCTA:\nIf this post resonated, "${ctx.title}" goes much deeper. Order at ${ctx.link}.\n\nKEYWORDS: ${kwLine || ctx.audience}`,
        hashtags: buildTags(ctx, ["BlogPost", "AuthorBlog"]),
        cta: `Read the full post and order "${ctx.title}" at ${ctx.link}`,
        score: 87, format: "blog",
      };
    },
    carousel_outline: (ctx, seed) => {
      const topic = ctx.topic || `the key lessons in "${ctx.title}"`;
      return {
        body: `CAROUSEL: ${topic}\n\nSlide 1 (Cover):\n"${topic}"\nFrom "${ctx.title}" by ${ctx.author}\n\nSlide 2: The Problem\n"Most ${ctx.audience} struggle with this — and don't realize why."\n\nSlide 3: Lesson 1\n[Insert first key principle]\n\nSlide 4: Lesson 2\n[Insert second key principle — practical, actionable]\n\nSlide 5: Lesson 3\n[Insert third key principle — the unexpected truth]\n\nSlide 6: The Takeaway\n"${ctx.blurb}"\n\nSlide 7 (CTA):\nGet the full story. Order "${ctx.title}" at ${ctx.link}`,
        hashtags: buildTags(ctx, ["Carousel", "AuthorTips"]),
        cta: "Save this carousel and share with someone who needs it.", score: 81, format: "carousel",
      };
    },
    evergreen: (ctx, seed) => {
      const variants = [
        `Still recommending "${ctx.title}" to every ${ctx.audience} I meet.\n\n${ctx.blurb}\n\nGet your copy: ${ctx.link}`,
        `Some books are for a moment. Some are for a season. "${ctx.title}" is one of those rare ones that stays with you.\n\n${ctx.link}`,
      ];
      return { body: pick(variants, seed), hashtags: buildTags(ctx, ["EvergreenContent", "BookRecommendation"]), cta: "Order your copy today.", score: 74, format: "text_post" };
    },
    devotional: (ctx, _seed) => ({
      body: `DEVOTIONAL\n\nTitle: Walking in Purpose\n\nTeaching:\n${ctx.blurb}\n\nReflection Questions:\n1. How does this theme apply to your current season?\n2. What is God inviting you to trust Him with in this area?\n3. Who could you share this message with?\n\nPrayer:\nLord, give us wisdom to apply these truths today. Amen.\n\nFor the full book: ${ctx.link}`,
      hashtags: buildTags(ctx, ["Devotional", "FaithContent", "ChristianAuthor"]),
      cta: "Share this with someone who needs it today.", score: 85, format: "devotional",
    }),
  },
};

function fallbackGenerator(ctx: ContentCtx, _seed: number): GeneratedContent {
  return {
    body: `"${ctx.title}" by ${ctx.author} — for every ${ctx.audience} ready for what's next.\n\n${ctx.blurb}\n\nOrder here: ${ctx.link}`,
    hashtags: buildTags(ctx, ["MustRead", "BookRecommendation"]),
    cta: "Order your copy today.", score: 65, format: "text_post",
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
