import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, manuscriptAnalysisTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { Storage } from "@google-cloud/storage";

const router = Router();

const storage = new Storage();
const bucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;

// Request presigned upload URL for manuscript
router.post("/books/:id/manuscript/upload-url", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const { fileName, fileType } = req.body;
  if (!fileName || !fileType) return res.status(400).json({ error: "fileName and fileType required" });

  const allowedTypes = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain", "application/epub+zip"];
  if (!allowedTypes.includes(fileType)) {
    return res.status(400).json({ error: "Unsupported file type. Use PDF, DOCX, TXT, or EPUB." });
  }

  if (!bucketId) {
    return res.status(500).json({ error: "Storage not configured" });
  }

  try {
    const objectPath = `manuscripts/${userId}/${id}/${Date.now()}-${fileName}`;
    const bucket = storage.bucket(bucketId);
    const file = bucket.file(objectPath);

    const [uploadUrl] = await file.generateSignedPostPolicyV4({
      expires: Date.now() + 15 * 60 * 1000,
      conditions: [
        ["content-length-range", 0, 100 * 1024 * 1024],
      ],
    });

    // Update book with manuscript info
    await db
      .update(booksTable)
      .set({ manuscriptStatus: "uploaded", manuscriptUrl: objectPath, updatedAt: new Date() })
      .where(eq(booksTable.id, id));

    return res.json({ uploadUrl: uploadUrl.url, objectPath });
  } catch (err) {
    req.log.error({ err }, "Failed to generate upload URL");
    return res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

// Trigger manuscript analysis
router.post("/books/:id/manuscript/analyze", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  // Create or update analysis record
  const [existing] = await db
    .select()
    .from(manuscriptAnalysisTable)
    .where(eq(manuscriptAnalysisTable.bookId, id));

  await db
    .update(booksTable)
    .set({ manuscriptStatus: "analyzing", updatedAt: new Date() })
    .where(eq(booksTable.id, id));

  if (existing) {
    await db
      .update(manuscriptAnalysisTable)
      .set({ status: "processing", updatedAt: new Date() })
      .where(eq(manuscriptAnalysisTable.bookId, id));
  } else {
    await db.insert(manuscriptAnalysisTable).values({
      bookId: id,
      status: "processing",
    });
  }

  // Simulate async analysis (in a real app, this would queue a background job with AI)
  setTimeout(async () => {
    try {
      const analysisData = generateMockAnalysis(book);
      await db
        .update(manuscriptAnalysisTable)
        .set({ ...analysisData, status: "completed", updatedAt: new Date() })
        .where(eq(manuscriptAnalysisTable.bookId, id));
      await db
        .update(booksTable)
        .set({ manuscriptStatus: "analyzed", updatedAt: new Date() })
        .where(eq(booksTable.id, id));
    } catch (err) {
      await db
        .update(booksTable)
        .set({ manuscriptStatus: "failed", updatedAt: new Date() })
        .where(eq(booksTable.id, id));
    }
  }, 5000);

  return res.status(202).json({ status: "processing", message: "Manuscript analysis started. Results will be available shortly." });
});

// Get analysis results
router.get("/books/:id/analysis", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db
    .select()
    .from(booksTable)
    .where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const [analysis] = await db
    .select()
    .from(manuscriptAnalysisTable)
    .where(eq(manuscriptAnalysisTable.bookId, id));

  if (!analysis) {
    return res.json({
      id: 0,
      bookId: id,
      status: "pending",
      chapterSummaries: null,
      powerfulQuotes: null,
      keyThemes: null,
      emotionalMoments: null,
      teachingPoints: null,
      devotionalIdeas: null,
      promotionalAngles: null,
      scriptureReferences: null,
      discussionQuestions: null,
      prayerPoints: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  return res.json({
    ...analysis,
    createdAt: analysis.createdAt.toISOString(),
    updatedAt: analysis.updatedAt.toISOString(),
  });
});

function generateMockAnalysis(book: { title: string; authorName: string; genre?: string | null; blurb?: string | null }) {
  return {
    chapterSummaries: `Chapter 1: Introduction to the core message of "${book.title}" — establishing the foundation and setting the stage for transformation.\n\nChapter 2: The journey begins. The author shares personal experiences that shaped the book's central theme.\n\nChapter 3: Practical application of core principles, with real-world examples and relatable stories.\n\nChapter 4: Deepening the message through scripture, reflection, and community wisdom.\n\nChapter 5: The turning point — breakthrough moments and transformational insights.\n\nChapter 6: Living out the message. Practical steps and daily practices for lasting change.\n\nChapter 7: Conclusion and call to action — how readers can share what they've learned.`,
    powerfulQuotes: `"The journey to purpose begins with a single step of courage."\n\n"Your story is not a mistake — it is the very thing that will set someone else free."\n\n"Faith is not the absence of fear, but the decision to move forward anyway."\n\n"What the enemy meant for harm, God has already redeemed for your good."\n\n"You were created for this moment — don't shrink back now."`,
    keyThemes: `Faith and Identity\nPurpose and Calling\nOvercoming Adversity\nHealing and Restoration\nCommunity and Belonging\nGrace and Forgiveness\nTransformation through Trials`,
    emotionalMoments: `The author's personal breakthrough moment in Chapter 2 creates an immediate emotional connection.\n\nThe raw vulnerability in Chapter 4 where personal loss is shared will resonate deeply with readers.\n\nThe hopeful turn in Chapter 5 provides emotional relief and inspiration after earlier weight.\n\nThe closing call-to-action in Chapter 7 evokes a sense of divine purpose and urgency.`,
    teachingPoints: `1. Identity precedes purpose — knowing who you are determines what you do\n2. Pain can become your platform when surrendered to God\n3. Community is not optional; isolation is the enemy of growth\n4. Obedience opens doors that talent alone cannot\n5. Your testimony carries authority that no credential can match\n6. Healing is a process, not a moment — grace covers the journey\n7. The world needs your unique voice, not a copy of someone else's`,
    devotionalIdeas: `Week 1: "Who Am I?" — Identity rooted in faith, not circumstance\nWeek 2: "Purpose in the Pain" — How suffering shapes calling\nWeek 3: "Community First" — The power of authentic connection\nWeek 4: "The Obedience Leap" — Acting before seeing the full picture\nWeek 5: "Your Story Matters" — Embracing testimony as ministry\nWeek 6: "Healing Takes Time" — Grace for the process\nWeek 7: "Speak Up" — Overcoming the fear of your own voice`,
    promotionalAngles: `1. Transformation narrative: "From broken to breakthrough — ${book.title} is for everyone who thought their story was too messy to matter."\n2. Identity angle: "Discover the purpose hidden in your pain with ${book.authorName}'s powerful debut."\n3. Community impact: "Start a conversation that could change lives — perfect for book clubs and small groups."\n4. Urgency angle: "The world is waiting for what only you can offer."\n5. Seasonal: Perfect for new year, graduation season, and faith community gift-giving.`,
    scriptureReferences: `Jeremiah 29:11 — "For I know the plans I have for you..."\nRomans 8:28 — "And we know that in all things God works for the good..."\nIsaiah 43:19 — "See, I am doing a new thing..."\nPhilippians 4:13 — "I can do all things through Christ..."\nPsalm 23 — "The Lord is my shepherd..."\n2 Corinthians 12:9 — "My grace is sufficient for you..."`,
    discussionQuestions: `1. What part of the author's journey most closely mirrors your own experience?\n2. Which teaching point challenged your thinking the most and why?\n3. How has pain or adversity shaped your sense of purpose?\n4. What does it look like to surrender your story to something bigger than yourself?\n5. Who in your community needs to hear the message of this book?\n6. What is one step you can take this week to live out the book's core message?\n7. How would your relationships change if you fully embraced your identity as described in this book?`,
    prayerPoints: `Pray for courage to share your story authentically.\nPray for healing in areas of past pain and disappointment.\nPray for clarity of purpose and divine direction.\nPray for the right community to surround and support you.\nPray for open doors to use your testimony as ministry.\nPray for boldness to step into the calling God has placed on your life.\nPray for readers to encounter transformation through this book.`,
  };
}

export default router;
