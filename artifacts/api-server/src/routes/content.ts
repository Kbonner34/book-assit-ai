import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, contentItemsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  GenerateContentBody,
  UpdateContentBody,
  ImproveContentBody,
  RestoreContentVersionBody,
} from "@workspace/api-zod";
import {
  generateContent, scoreContent, improveContent, optimizeContent,
  applyBrandVoice, buildContext, addToHistory,
  type BookRecord, type RewriteHistoryEntry, type ScoreBreakdown,
} from "../lib/content-engine";

const router = Router();

// ─── DTO helper ────────────────────────────────────────────────────────────────
function toDto(item: typeof contentItemsTable.$inferSelect) {
  return { ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
}

function getBook(id: number, userId: string) {
  return db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
}

function getItem(id: number) {
  return db.select().from(contentItemsTable).where(eq(contentItemsTable.id, id));
}

async function getBookForItem(item: typeof contentItemsTable.$inferSelect, userId: string) {
  const [book] = await getBook(item.bookId, userId);
  return book;
}

// ─── List content ──────────────────────────────────────────────────────────────
router.get("/books/:id/content", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await getBook(id, userId);
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));
  return res.json(items.map(toDto));
});

// ─── Content Memory ────────────────────────────────────────────────────────────
router.get("/books/:id/content/memory", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await getBook(id, userId);
  if (!book) return res.status(404).json({ error: "Book not found" });

  const items = await db.select().from(contentItemsTable).where(eq(contentItemsTable.bookId, id));

  const platformMap = new Map<string, number>();
  const typeMap = new Map<string, number>();
  const hooks: string[] = [];
  const ctaSet = new Set<string>();

  for (const item of items) {
    platformMap.set(item.platform, (platformMap.get(item.platform) ?? 0) + 1);
    typeMap.set(item.contentType, (typeMap.get(item.contentType) ?? 0) + 1);
    const firstLine = item.content.split("\n").find(l => l.trim().length > 10 && !l.startsWith("Platform:") && !l.startsWith("["));
    if (firstLine) hooks.push(firstLine.trim().slice(0, 120));
    if (item.callToAction) ctaSet.add(item.callToAction.trim().slice(0, 80));
  }

  const topicPatterns = [/Today['']s (?:thought|focus): ([^.]+)/i, /this week.*focusing on ([^.—]+)/i];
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
    recentHooks: [...new Set(hooks)].slice(-10).reverse(),
    recentTopics: [...topicSet].slice(0, 8),
    usedCtAs: [...ctaSet].slice(0, 10),
  });
});

// ─── Generate content ──────────────────────────────────────────────────────────
router.post("/books/:id/content/generate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await getBook(id, userId);
  if (!book) return res.status(404).json({ error: "Book not found" });

  const parsed = GenerateContentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const { contentTypes, platforms, calendarDays, topic, category, contentMode } = parsed.data;
  const PLATFORMS = ["Instagram", "Facebook", "LinkedIn", "Twitter/X", "Threads", "Pinterest", "TikTok", "YouTube Shorts"];
  const selectedPlatforms = platforms && platforms.length > 0 ? platforms : PLATFORMS.slice(0, 4);
  const days = calendarDays ?? 30;
  const effectiveMode = contentMode || book.contentMode || "faith_based";

  const [{ count: existingCount }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(contentItemsTable)
    .where(eq(contentItemsTable.bookId, id));

  const generated: typeof contentItemsTable.$inferSelect[] = [];
  let variantSeed = Number(existingCount) + Math.floor(Math.random() * 37);

  const ctx = buildContext(book as BookRecord, effectiveMode, topic || undefined, category || undefined);

  for (const platform of selectedPlatforms) {
    for (const contentType of contentTypes) {
      const gen = generateContent(book as BookRecord, platform, contentType, variantSeed++, effectiveMode, topic || undefined, category || undefined);
      if (!gen) continue;

      const bodyWithVoice = applyBrandVoice(gen.body, book.brandVoice, book.brandVoiceCustomInstructions);
      const scoreData = scoreContent(bodyWithVoice, platform, contentType, effectiveMode, book as BookRecord);

      const daysOffset = Math.floor(Math.random() * days);
      const calDate = new Date();
      calDate.setDate(calDate.getDate() + daysOffset);

      const [item] = await db.insert(contentItemsTable).values({
        bookId: id, contentType, platform,
        content: bodyWithVoice,
        hashtags: gen.hashtags,
        callToAction: gen.cta,
        score: scoreData.overall,
        scoreBreakdown: scoreData as unknown as Record<string, unknown>,
        scoreExplanation: `${scoreData.working.slice(0, 2).join(" · ")} — ${scoreData.improve[0] || ""}`,
        recommendedFormat: gen.format,
        calendarDate: calDate.toISOString().split("T")[0],
        isApproved: false, isPublished: false,
      }).returning();

      generated.push(item);
    }
  }

  return res.json(generated.map(toDto));
});

// ─── Improve content ───────────────────────────────────────────────────────────
router.post("/content/:id/improve", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const parsed = ImproveContentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const { improvementType } = parsed.data;
  const effectiveMode = book.contentMode || "faith_based";
  const ctx = buildContext(book as BookRecord, effectiveMode);
  ctx.topic = item.platform; // pass platform as topic for strengthen_cta

  const newContent = improveContent(item.content, improvementType, ctx);

  const existingHistory = Array.isArray(item.rewriteHistory) ? (item.rewriteHistory as RewriteHistoryEntry[]) : [];
  const label = existingHistory.length === 0 ? "Original" : `Rewrite ${existingHistory.length}`;
  const newHistory = addToHistory(existingHistory, item.content, label);

  const newScore = scoreContent(newContent, item.platform, item.contentType, effectiveMode, book as BookRecord);

  const improvementLabels: Record<string, string> = {
    make_shorter: "Make shorter", make_longer: "Make longer", make_more_emotional: "More emotional",
    make_more_bold: "More bold", make_more_professional: "More professional", make_more_inspirational: "More inspirational",
    make_more_devotional: "More devotional", make_more_viral: "More viral", rewrite_hook: "Rewrite hook",
    strengthen_cta: "Strengthen CTA", add_storytelling: "Add storytelling", add_scripture: "Add scripture",
    remove_scripture: "Remove scripture", less_ai_generated: "Less AI-generated",
  };

  const [updated] = await db.update(contentItemsTable).set({
    content: newContent,
    score: newScore.overall,
    scoreBreakdown: newScore as unknown as Record<string, unknown>,
    scoreExplanation: `${improvementLabels[improvementType] || improvementType}: ${newScore.working.slice(0, 1).join(" · ")}`,
    rewriteHistory: newHistory as unknown as Record<string, unknown>[],
    updatedAt: new Date(),
  }).where(eq(contentItemsTable.id, id)).returning();

  return res.json(toDto(updated));
});

// ─── Optimize content ──────────────────────────────────────────────────────────
router.post("/content/:id/optimize", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const effectiveMode = book.contentMode || "faith_based";
  const ctx = buildContext(book as BookRecord, effectiveMode);

  // Use existing score or compute fresh
  const currentScore = (item.scoreBreakdown as ScoreBreakdown | null) ??
    scoreContent(item.content, item.platform, item.contentType, effectiveMode, book as BookRecord);

  const optimized = optimizeContent(item.content, currentScore, ctx);

  const existingHistory = Array.isArray(item.rewriteHistory) ? (item.rewriteHistory as RewriteHistoryEntry[]) : [];
  const label = existingHistory.length === 0 ? "Original" : `Version ${existingHistory.length}`;
  const newHistory = addToHistory(existingHistory, item.content, label);

  const newScore = scoreContent(optimized, item.platform, item.contentType, effectiveMode, book as BookRecord);

  const [updated] = await db.update(contentItemsTable).set({
    content: optimized,
    score: newScore.overall,
    scoreBreakdown: newScore as unknown as Record<string, unknown>,
    scoreExplanation: `Optimized: ${newScore.working.join(" · ")}`,
    rewriteHistory: newHistory as unknown as Record<string, unknown>[],
    updatedAt: new Date(),
  }).where(eq(contentItemsTable.id, id)).returning();

  return res.json(toDto(updated));
});

// ─── Restore version ───────────────────────────────────────────────────────────
router.post("/content/:id/restore", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const parsed = RestoreContentVersionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const history = Array.isArray(item.rewriteHistory) ? (item.rewriteHistory as RewriteHistoryEntry[]) : [];
  const { versionIndex } = parsed.data;

  if (versionIndex < 0 || versionIndex >= history.length) {
    return res.status(400).json({ error: "Invalid version index" });
  }

  const restored = history[versionIndex];
  const updatedHistory = addToHistory(history, item.content, `Pre-restore (was ${history.length})`);
  const effectiveMode = book.contentMode || "faith_based";
  const newScore = scoreContent(restored.content, item.platform, item.contentType, effectiveMode, book as BookRecord);

  const [updated] = await db.update(contentItemsTable).set({
    content: restored.content,
    score: newScore.overall,
    scoreBreakdown: newScore as unknown as Record<string, unknown>,
    scoreExplanation: `Restored: ${restored.label}`,
    rewriteHistory: updatedHistory as unknown as Record<string, unknown>[],
    updatedAt: new Date(),
  }).where(eq(contentItemsTable.id, id)).returning();

  return res.json(toDto(updated));
});

// ─── Repurpose ─────────────────────────────────────────────────────────────────
router.post("/content/:id/repurpose", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const blogContent = item.content;
  const effectiveMode = book.contentMode || "faith_based";
  const titleMatch = blogContent.match(/^TITLE:\s*(.+)$/m);
  const blogTitle = titleMatch?.[1]?.trim() || book.title;
  const bodyMatch = blogContent.match(/INTRO:\n([\s\S]*?)(?:\n---|\n\n---)/);
  const blogIntro = bodyMatch?.[1]?.trim() || book.blurb || "";

  const repurposed: typeof contentItemsTable.$inferSelect[] = [];
  const now = new Date();
  const calDate = (offset: number) => { const d = new Date(now); d.setDate(d.getDate() + offset); return d.toISOString().split("T")[0]; };

  const saveItem = async (
    contentType: string, platform: string, content: string, hashtags: string,
    callToAction: string, score: number, format: string, calOffset: number
  ) => {
    const withVoice = applyBrandVoice(content, book.brandVoice, book.brandVoiceCustomInstructions);
    const scoreData = scoreContent(withVoice, platform, contentType, effectiveMode, book as BookRecord);
    const [saved] = await db.insert(contentItemsTable).values({
      bookId: book.id, contentType, platform, content: withVoice,
      hashtags, callToAction, score: scoreData.overall,
      scoreBreakdown: scoreData as unknown as Record<string, unknown>,
      scoreExplanation: scoreData.working.join(" · "),
      recommendedFormat: format, calendarDate: calDate(calOffset),
      isApproved: false, isPublished: false,
    }).returning();
    repurposed.push(saved);
  };

  // 10 social posts
  const socialCombos = [
    ["caption", "Instagram"], ["post", "Facebook"], ["post", "LinkedIn"], ["post", "Twitter/X"],
    ["post", "Threads"], ["teaching_point", "Instagram"], ["reader_reflection", "Facebook"],
    ["storytelling", "Instagram"], ["teaching_point", "LinkedIn"], ["post", "LinkedIn"],
  ] as const;
  for (let i = 0; i < socialCombos.length; i++) {
    const [type, plat] = socialCombos[i];
    const gen = generateContent(book as BookRecord, plat, type, 100 + i, effectiveMode, blogTitle);
    if (!gen) continue;
    const body = `[Repurposed from: "${blogTitle}"]\n\n${gen.body}`;
    await saveItem(type, plat, body, gen.hashtags, gen.cta, gen.score, gen.format, i * 2);
  }

  // 5 quote graphics
  const quotePlatforms = ["Instagram", "Facebook", "Pinterest", "Twitter/X", "LinkedIn"] as const;
  for (let i = 0; i < 5; i++) {
    const gen = generateContent(book as BookRecord, quotePlatforms[i], "quote_graphic", 200 + i, effectiveMode, blogTitle);
    if (gen) await saveItem("quote_graphic", quotePlatforms[i], gen.body, gen.hashtags, gen.cta, gen.score, gen.format, 3 + i);
  }

  // 3 emails
  const subjects = [
    `A post I just published: "${blogTitle}"`,
    `This week from ${book.authorName}: ${blogTitle}`,
    `For ${book.targetAudience || "you"} — ${blogTitle}`,
  ];
  for (let i = 0; i < 3; i++) {
    const body = `Subject: ${subjects[i]}\n\nHey,\n\nI just published something I think you'll find genuinely useful.\n\nTitle: "${blogTitle}"\n\n${blogIntro}\n\nRead the full post here: ${book.amazonLink || "[link]"}\n\nReply and let me know what hit closest.\n\n${book.authorName}`;
    await saveItem("newsletter", "Email", body, "", "Reply with your thoughts.", 83, "email", 7 + i * 3);
  }

  // 3 video scripts
  const scripts = [
    `[Hook]\n"${blogTitle} — here's what most people miss."\n\n[Value]\n${blogIntro.split(".")[0] || "The insight"}\n\n[CTA]\nFull post linked in bio.`,
    `[Hook]\nI just wrote about "${blogTitle}" and one thing surprised me.\n\n[Reveal]\n${blogIntro.split(".")[0] || "The insight"}\n\n[CTA]\nComment "POST" and I'll send you the link.`,
    `[Talking head]\n"For ${book.targetAudience || "you"} — this post is for you."\n\n"${blogTitle}"\n\n→ What it covers\n→ Why it matters\n→ What to do with it\n\nLink in bio.`,
  ];
  const scriptPlats = ["TikTok", "YouTube Shorts", "Instagram"] as const;
  for (let i = 0; i < 3; i++) {
    await saveItem("script", scriptPlats[i], scripts[i], buildTags({ keywords: [], mode: effectiveMode, title: book.title } as any, ["BookTok", "FYP"]), "Link in bio.", 86, "reel", 10 + i);
  }

  // 3 carousels
  for (let i = 0; i < 3; i++) {
    const gen = generateContent(book as BookRecord, "Instagram", "carousel_outline", 300 + i, effectiveMode, blogTitle);
    if (gen) await saveItem("carousel_outline", "Instagram", gen.body, gen.hashtags, gen.cta, gen.score, "carousel", 14 + i);
  }

  // 3 reflections
  const reflections = [
    `From my latest post on "${blogTitle}":\n\nOne question worth sitting with this week:\n\nWhat's one thing you've known for a long time that you haven't yet acted on?\n\nDrop your answer below.`,
    `After writing about "${blogTitle}", I keep coming back to this:\n\nWhat would you do differently if you knew the outcome was guaranteed?\n\nSeriously — I want to know. Drop it in the comments.`,
    `Three questions inspired by "${blogTitle}":\n\n1. What's the real thing holding you back?\n2. What would this look like if it were easy?\n3. Who needs to hear what you've been keeping to yourself?\n\nNo right answers. Just honest ones.`,
  ];
  const reflPlats = ["Instagram", "Facebook", "LinkedIn"] as const;
  for (let i = 0; i < 3; i++) {
    await saveItem("reader_reflection", reflPlats[i], reflections[i], buildTags({ keywords: [], mode: effectiveMode, title: book.title } as any, ["ReaderReflection"]), "Drop your answer below.", 78, "text_post", 17 + i);
  }

  // 1 devotional if faith-based
  if (effectiveMode === "faith_based") {
    const gen = generateContent(book as BookRecord, "_default", "devotional", 400, effectiveMode, blogTitle);
    if (gen) await saveItem("devotional", "Email", gen.body, gen.hashtags, gen.cta, gen.score, "devotional", 21);
  }

  return res.json(repurposed.map(toDto));
});

// ─── Update ────────────────────────────────────────────────────────────────────
router.patch("/content/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const parsed = UpdateContentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json(toDto(updated));
});

// ─── Delete ────────────────────────────────────────────────────────────────────
router.delete("/content/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  await db.delete(contentItemsTable).where(eq(contentItemsTable.id, id));
  return res.status(204).send();
});

// ─── Approve ───────────────────────────────────────────────────────────────────
router.post("/content/:id/approve", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isApproved: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json(toDto(updated));
});

// ─── Mark published ────────────────────────────────────────────────────────────
router.post("/content/:id/mark-published", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [updated] = await db.update(contentItemsTable).set({ isApproved: true, isPublished: true, updatedAt: new Date() }).where(eq(contentItemsTable.id, id)).returning();
  return res.json(toDto(updated));
});

// ─── Duplicate ─────────────────────────────────────────────────────────────────
router.post("/content/:id/duplicate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [item] = await getItem(id);
  if (!item) return res.status(404).json({ error: "Content not found" });
  const book = await getBookForItem(item, userId);
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const [dup] = await db.insert(contentItemsTable).values({
    bookId: item.bookId, contentType: item.contentType, platform: item.platform,
    content: item.content, hashtags: item.hashtags, callToAction: item.callToAction,
    score: item.score, isApproved: false, isPublished: false,
    recommendedFormat: item.recommendedFormat, calendarDate: item.calendarDate,
    scoreBreakdown: item.scoreBreakdown, scoreExplanation: item.scoreExplanation,
  }).returning();

  return res.status(201).json(toDto(dup));
});

// ─── Tag helper for repurpose ──────────────────────────────────────────────────
function buildTags(ctx: { title: string; mode?: string; keywords: string[] }, extras: string[]): string {
  const base = ctx.mode === "faith_based"
    ? ["Faith", "ChristianAuthor"]
    : ["AuthorLife", "IndieAuthor"];
  const titleTag = ctx.title.replace(/[^a-zA-Z0-9]/g, "");
  return ["#" + titleTag, ...base.map(t => "#" + t), ...extras.map(t => "#" + t)].slice(0, 7).join(" ");
}

export default router;
