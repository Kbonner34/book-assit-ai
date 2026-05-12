import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, optimizationReportsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

// Get optimization report for a book
router.get("/books/:id/optimization", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const [report] = await db.select().from(optimizationReportsTable).where(eq(optimizationReportsTable.bookId, id));
  if (!report) {
    return res.json({
      id: 0,
      bookId: id,
      overallScore: null,
      titleScore: null,
      blurbScore: null,
      keywordScore: null,
      descriptionScore: null,
      weaknesses: null,
      opportunities: null,
      improvements: null,
      optimizedDescription: null,
      optimizedBlurb: null,
      optimizedKeywords: null,
      optimizedBio: null,
      pressRelease: null,
      backCoverCopy: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  return res.json({ ...report, createdAt: report.createdAt.toISOString(), updatedAt: report.updatedAt.toISOString() });
});

// Run optimization analysis
router.post("/books/:id/optimization/analyze", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const reportData = generateOptimizationReport(book);

  const existing = await db.select().from(optimizationReportsTable).where(eq(optimizationReportsTable.bookId, id));
  let report;

  if (existing.length > 0) {
    [report] = await db.update(optimizationReportsTable)
      .set({ ...reportData, updatedAt: new Date() })
      .where(eq(optimizationReportsTable.bookId, id))
      .returning();
  } else {
    [report] = await db.insert(optimizationReportsTable)
      .values({ bookId: id, ...reportData })
      .returning();
  }

  // Update book optimization score
  await db.update(booksTable)
    .set({ optimizationScore: reportData.overallScore, updatedAt: new Date() })
    .where(eq(booksTable.id, id));

  return res.json({ ...report, createdAt: report.createdAt.toISOString(), updatedAt: report.updatedAt.toISOString() });
});

type BookRecord = {
  title: string;
  authorName: string;
  description?: string | null;
  blurb?: string | null;
  keywords?: string | null;
  genre?: string | null;
  targetAudience?: string | null;
  tone?: string | null;
  amazonLink?: string | null;
};

function generateOptimizationReport(book: BookRecord) {
  const hasDescription = !!book.description && book.description.length > 100;
  const hasBlurb = !!book.blurb && book.blurb.length > 50;
  const hasKeywords = !!book.keywords && book.keywords.split(",").length >= 3;
  const hasGenre = !!book.genre;
  const hasAudience = !!book.targetAudience;

  const titleScore = book.title.length > 5 && book.title.length < 60 ? 78 : 60;
  const blurbScore = hasBlurb ? 82 : 45;
  const keywordScore = hasKeywords ? 75 : 40;
  const descriptionScore = hasDescription ? 80 : 35;
  const overallScore = Math.round((titleScore + blurbScore + keywordScore + descriptionScore) / 4);

  const weaknesses = [
    !hasDescription ? "• Amazon description is missing or too short — this is the #1 factor in conversion." : null,
    !hasBlurb ? "• Book blurb is not provided — this is what readers use to decide if they'll buy." : null,
    !hasKeywords ? "• Keywords are missing or insufficient — you need at least 7 strong keywords for Amazon visibility." : null,
    !hasGenre ? "• Genre/category is not specified — this affects discoverability in Amazon search." : null,
    !hasAudience ? "• Target audience is not defined — knowing your reader helps focus all marketing efforts." : null,
    titleScore < 70 ? "• Title could be more compelling — consider adding a subtitle that clarifies the promise of the book." : null,
  ].filter(Boolean).join("\n");

  const opportunities = `• Adding a 7-keyword Amazon backend keyword strategy could increase visibility by 40-60%.\n• A subtitle that includes your primary keyword can dramatically improve search ranking.\n• An optimized Amazon description using the AIDA formula (Attention, Interest, Desire, Action) converts significantly better.\n• A professional author bio with your credentials and mission builds trust with new readers.\n• A press release can unlock media coverage, podcast invitations, and review opportunities.\n• Getting into 2 Amazon categories (primary + secondary) maximizes your bestseller ranking opportunities.`;

  const improvements = `1. Write a 300-word Amazon description that opens with a hook, builds tension, and ends with a clear CTA.\n2. Create 7 targeted keywords using Amazon's keyword tool and long-tail search phrases.\n3. Develop a subtitle that includes your primary keyword and clearly states the book's promise.\n4. Write a compelling author bio (150-200 words) that establishes authority and connection.\n5. Create a back-cover copy version (150 words max) for physical and digital marketing.\n6. Request at least 10 honest reviews from your launch team in the first two weeks.\n7. Use A+ Content on Amazon (if eligible) to create a richer book page with images and comparison tables.`;

  return {
    overallScore,
    titleScore,
    blurbScore,
    keywordScore,
    descriptionScore,
    weaknesses: weaknesses || "No critical weaknesses detected. Continue optimizing for top performance.",
    opportunities,
    improvements,
    optimizedDescription: `[HOOK] What if your greatest pain was actually your greatest platform?\n\n${book.description || `In "${book.title}," ${book.authorName} takes readers on a transformative journey that challenges everything they thought they knew about purpose, identity, and calling.`}\n\n[INTEREST] This is not another self-help book. This is a story — raw, honest, and redemptive — that will make you feel less alone and more empowered than you have in years.\n\n[DESIRE] Readers are already calling it "the book I needed 10 years ago." Whether you are in the middle of a painful season or standing on the edge of your next chapter, "${book.title}" will meet you exactly where you are.\n\n[ACTION] If you've been waiting for a sign to take the next step — this is it. Order your copy today.`,
    optimizedBlurb: `${book.blurb || `"${book.title}" by ${book.authorName} is the book that dares to go where most self-help books won't — into the real, messy, sacred space of transformation. Written for ${book.targetAudience || "anyone who has ever felt stuck between who they were and who they are becoming"}, this is the story that will remind you your life is not an accident — it is an assignment.`}`,
    optimizedKeywords: book.keywords || `${book.title}, ${book.authorName}, Christian self-help, faith and purpose, personal transformation, devotional, inspirational books, spiritual growth, Christian living`,
    optimizedBio: `${book.authorName} is an author, speaker, and advocate for ${book.targetAudience || "people walking through seasons of transition and transformation"}. Known for combining authentic storytelling with practical faith-based wisdom, ${book.authorName}'s work has helped thousands of readers discover purpose in their pain and courage in their calling. When not writing or speaking, ${book.authorName} is passionate about building communities where people feel seen, known, and empowered to live out their God-given potential. "${book.title}" is ${book.authorName}'s latest offering — and perhaps the most personal work yet.`,
    pressRelease: `FOR IMMEDIATE RELEASE\n\nLocal Author ${book.authorName} Releases New Book "${book.title}" — A Transformative Journey of Purpose and Faith\n\n[CITY, STATE] — ${book.authorName}, [title/credentials], is proud to announce the release of "${book.title}," a compelling new work that explores [core theme] through the lens of personal faith and transformation.\n\nTargeted to ${book.targetAudience || "a wide audience of readers"}, "${book.title}" offers a fresh, honest perspective on [key topic] that has already been described by early readers as "life-changing" and "the book I needed years ago."\n\n"I wrote this book because I needed it," says ${book.authorName}. "And I believe there are thousands of people who need it too."\n\n"${book.title}" is available now [on Amazon / at major retailers]. For media inquiries, speaking requests, or review copies, please contact [contact info].\n\n###`,
    backCoverCopy: `What if your story — every broken piece of it — was exactly the raw material God needed to build something extraordinary?\n\nIn "${book.title}," ${book.authorName} takes you on a deeply personal journey through [theme] to the other side of transformation. This is not a book of easy answers. It is an invitation into the kind of honest, courageous living that changes everything.\n\nYou will discover:\n• [Key takeaway 1]\n• [Key takeaway 2]\n• [Key takeaway 3]\n\nPerfect for ${book.targetAudience || "anyone ready for their next chapter"}, "${book.title}" is the book you'll read and then immediately hand to a friend.\n\n${book.authorName} is [one-sentence bio].`,
  };
}

export default router;
