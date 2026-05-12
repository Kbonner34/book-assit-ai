import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { booksTable, devotionalsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  GenerateDevotionalsBody,
  UpdateDevotionalBody,
} from "@workspace/api-zod";

const router = Router();

// List devotionals for a book
router.get("/books/:id/devotionals", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const devs = await db.select().from(devotionalsTable).where(eq(devotionalsTable.bookId, id));
  return res.json(devs.map(d => ({ ...d, createdAt: d.createdAt.toISOString(), updatedAt: d.updatedAt.toISOString() })));
});

// Generate devotionals
router.post("/books/:id/devotionals/generate", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, id), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const parsed = GenerateDevotionalsBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const { count, theme } = parsed.data;
  const generated = [];

  const devotionalTemplates = getDevotionalTemplates(book, theme);

  for (let i = 0; i < Math.min(count, devotionalTemplates.length); i++) {
    const template = devotionalTemplates[i % devotionalTemplates.length];
    const [dev] = await db.insert(devotionalsTable).values({
      bookId: id,
      title: template.title,
      scriptureRef: template.scriptureRef,
      teaching: template.teaching,
      reflectionQuestions: template.reflectionQuestions,
      prayer: template.prayer,
      relatedQuote: template.relatedQuote,
      socialCaption: template.socialCaption,
      emailVersion: template.emailVersion,
      promotionalCta: template.promotionalCta,
      weekNumber: i + 1,
    }).returning();
    generated.push(dev);
  }

  return res.json(generated.map(d => ({ ...d, createdAt: d.createdAt.toISOString(), updatedAt: d.updatedAt.toISOString() })));
});

// Get a single devotional
router.get("/devotionals/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [dev] = await db.select().from(devotionalsTable).where(eq(devotionalsTable.id, id));
  if (!dev) return res.status(404).json({ error: "Devotional not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, dev.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  return res.json({ ...dev, createdAt: dev.createdAt.toISOString(), updatedAt: dev.updatedAt.toISOString() });
});

// Update devotional
router.patch("/devotionals/:id", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id);
  const [dev] = await db.select().from(devotionalsTable).where(eq(devotionalsTable.id, id));
  if (!dev) return res.status(404).json({ error: "Devotional not found" });

  const [book] = await db.select().from(booksTable).where(and(eq(booksTable.id, dev.bookId), eq(booksTable.clerkUserId, userId)));
  if (!book) return res.status(403).json({ error: "Forbidden" });

  const parsed = UpdateDevotionalBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

  const [updated] = await db.update(devotionalsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(devotionalsTable.id, id)).returning();
  return res.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() });
});

type BookRecord = { title: string; authorName: string; genre?: string | null; amazonLink?: string | null; blurb?: string | null; };

function getDevotionalTemplates(book: BookRecord, theme?: string) {
  const title = book.title;
  const author = book.authorName;
  const link = book.amazonLink || "[available now]";

  return [
    {
      title: "Walking in Your True Identity",
      scriptureRef: "Jeremiah 29:11 — 'For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.'",
      teaching: `So often we allow the voices of our past — the failures, the rejections, the moments we felt unseen — to define who we are today. But God's word declares something radically different about your identity.\n\nIn "${title}," ${author} unpacks the truth that your identity is not found in what you've done or what has been done to you. It is rooted in the unchanging character of the God who made you.\n\nWhen we learn to stand in that identity — not the identity given to us by our circumstances, but the one spoken over us before we were born — everything changes. The way we speak, the way we move through the world, the risks we dare to take.\n\nYou were not created to shrink. You were created to occupy the full space of your calling.`,
      reflectionQuestions: `1. Whose voice has had the loudest influence on how you see yourself?\n2. What would change in your life if you fully believed Jeremiah 29:11 was written specifically for you?\n3. Is there an area of your life where you are living below the identity God has given you?`,
      prayer: `Father, today I choose to release every label that was placed on me that was never from You. I receive the identity You have always spoken over my life — chosen, loved, purposeful, and called. Help me to walk in that truth today, even when my feelings say otherwise. In Jesus' name, Amen.`,
      relatedQuote: `"Your story is not a mistake — it is the very thing that will set someone else free." — ${author}, ${title}`,
      socialCaption: `You were not created to carry the labels others placed on you. Today's devotional from "${title}" is a reminder of who you actually are. Read the full devotional in the link below.`,
      emailVersion: `Subject: You are not who they said you were\n\nFriend,\n\nI want to speak directly to something today.\n\nYou are not who they said you were. You are not your worst moment. You are not your unfinished story.\n\nIn "${title}," I share the journey of discovering an identity that no circumstance could shake. Today's devotional is the first step.\n\nRead it here: [link]\n\nWalking with you,\n${author}`,
      promotionalCta: `Get the full story in "${title}" — available now at ${link}`,
    },
    {
      title: "When Purpose Hides in Pain",
      scriptureRef: "Romans 8:28 — 'And we know that in all things God works for the good of those who love him, who have been called according to his purpose.'",
      teaching: `There is a moment in every calling where the path runs directly through a valley you would never have chosen.\n\nFor ${author}, that valley became the birthplace of "${title}." And if you've ever wondered whether your suffering has a purpose, today's devotional is for you.\n\nGod does not waste pain. He does not ignore our tears or dismiss our seasons of loss. What He does — what only He can do — is work all of it together for a good that we cannot yet see from where we're standing.\n\nThe testimony you will one day carry was forged in the fire you are currently standing in. Don't leave before the miracle happens.`,
      reflectionQuestions: `1. What is the most painful chapter of your story that you still struggle to see purpose in?\n2. How have you seen God redeem a difficult situation in the past?\n3. What would it mean for you to trust God's goodness in your current season?`,
      prayer: `God, I will not pretend that this season is easy. But I choose to trust that You are working — even now, even here. Take this pain and make it into something that brings hope to someone else. I surrender this chapter to You. Amen.`,
      relatedQuote: `"What the enemy meant for harm, God has already redeemed for your good." — ${author}, ${title}`,
      socialCaption: `Your painful chapters are not the end of your story. This week's devotional from "${title}" will remind you why. Read it now — link in bio.`,
      emailVersion: `Subject: What God does with your pain\n\nFriend,\n\nI know some of you are in a painful season right now. I see you.\n\nI want to share something with you from "${title}" that changed my life when I wrote it — and I believe it will encourage you today.\n\nGod does not waste pain. He is working, even now.\n\nRead today's full devotional: [link]\n\nWith hope,\n${author}`,
      promotionalCta: `Read more in "${title}" — order your copy at ${link}`,
    },
    {
      title: "The Courage to Step Forward",
      scriptureRef: "Isaiah 43:19 — 'See, I am doing a new thing! Now it springs up; do you not perceive it? I am making a way in the wilderness and streams in the wasteland.'",
      teaching: `Faith is not the absence of fear. It is the decision to move forward anyway.\n\nOne of the most powerful themes in "${title}" is the invitation to step forward before you feel ready — before the path is fully clear, before everyone believes in you, before you have all the answers.\n\nGod specializes in making ways in wildernesses. He is not waiting for your circumstances to line up perfectly before He moves on your behalf. He is calling you to move first, in trust, and watch what He does next.\n\nThe new thing He is doing in your life requires you to release the old thing you've been holding onto.`,
      reflectionQuestions: `1. What is God calling you toward that requires courage you don't yet feel?\n2. What are you holding onto from your past that is preventing you from stepping into your future?\n3. What would your first step of faith look like this week?`,
      prayer: `Lord, give me the courage to step forward even when I cannot see the full path. I trust that You are making a way. I release what was and reach toward what is to come. Lead me, and I will follow. Amen.`,
      relatedQuote: `"Faith is not the absence of fear, but the decision to move forward anyway." — ${author}, ${title}`,
      socialCaption: `What if the thing you've been waiting to feel ready for is the very thing God is waiting for you to start? This week's devotional will challenge you to take your next step. Read it — link in bio.`,
      emailVersion: `Subject: God is making a way right now\n\nFriend,\n\nI want to challenge you with something today.\n\nWhat step have you been postponing because you didn't feel ready?\n\nIn "${title}," I explore how God's greatest moves often begin with someone's smallest act of courage.\n\nToday's devotional is your invitation to take that step.\n\nRead it here: [link]\n\nStepping forward with you,\n${author}`,
      promotionalCta: `Discover more in "${title}" — get your copy at ${link}`,
    },
    {
      title: "Your Voice Was Made for This",
      scriptureRef: "2 Timothy 1:7 — 'For the Spirit God gave us does not make us timid, but gives us power, love and self-discipline.'",
      teaching: `The world is full of voices. But there is a shortage of authentic ones.\n\nIn a season where everyone is performing, curating, and projecting, the most powerful thing you can offer is the unguarded truth of your own story.\n\n"${title}" is a call to recover your voice — not the polished, presentable version, but the real one that has been shaped by real experience, real faith, and real transformation.\n\nWhen you speak from that place, something shifts in the room. People don't just hear information — they recognize truth. And truth carries the kind of authority that no credential can manufacture.`,
      reflectionQuestions: `1. In what areas of your life have you been holding back your true voice?\n2. Who in your sphere of influence needs to hear your story?\n3. What is one way you can use your voice more authentically this week?`,
      prayer: `God, release the timidity that has silenced me. Fill me with the courage to speak what is true, to share what is real, and to trust that my voice — exactly as it is — is what someone needs to hear. Amen.`,
      relatedQuote: `"The journey to purpose begins with a single step of courage." — ${author}, ${title}`,
      socialCaption: `Your authentic voice is your most powerful marketing tool. It's also your most powerful ministry tool. This week's devotional from "${title}" will remind you why. Read it — link in bio.`,
      emailVersion: `Subject: The world needs your real voice\n\nFriend,\n\nI wrote "${title}" because I spent years believing my voice wasn't worthy of being heard.\n\nIf you've ever felt that way, today's devotional is written for you.\n\nYour voice — your real, unfiltered, been-through-something voice — is exactly what someone in your world is waiting to hear.\n\nRead today's devotional: [link]\n\nCheering for you,\n${author}`,
      promotionalCta: `Order "${title}" and find your voice — available at ${link}`,
    },
  ];
}

export default router;
