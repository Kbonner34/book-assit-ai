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

  const { count, theme, topic, scripture, audience, tone, relatedQuote, contentMode } = parsed.data;
  const effectiveMode = contentMode || book.contentMode || "faith_based";
  const generated = [];

  const opts = { theme, topic, scripture, audience, tone, relatedQuote, mode: effectiveMode };
  const templates = effectiveMode === "general"
    ? getGeneralTemplates(book, opts)
    : getFaithTemplates(book, opts);

  for (let i = 0; i < Math.min(count, 52); i++) {
    const template = templates[i % templates.length];
    const [dev] = await db.insert(devotionalsTable).values({
      bookId: id,
      title: template.title,
      scriptureRef: template.scriptureRef ?? null,
      teaching: template.teaching,
      reflectionQuestions: template.reflectionQuestions,
      prayer: template.prayer ?? null,
      relatedQuote: template.relatedQuote ?? null,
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

// ─── Types ───────────────────────────────────────────────────────────────────

type BookRecord = { title: string; authorName: string; genre?: string | null; amazonLink?: string | null; blurb?: string | null; targetAudience?: string | null; };

interface DevotionalOpts {
  theme?: string; topic?: string; scripture?: string; audience?: string;
  tone?: string; relatedQuote?: string; mode: string;
}

interface DevotionalTemplate {
  title: string; scriptureRef?: string; teaching: string;
  reflectionQuestions: string; prayer?: string; relatedQuote?: string;
  socialCaption: string; emailVersion: string; promotionalCta: string;
}

// ─── General (non-faith) templates ───────────────────────────────────────────

function getGeneralTemplates(book: BookRecord, opts: DevotionalOpts): DevotionalTemplate[] {
  const { title, authorName: author, amazonLink, blurb, targetAudience } = book;
  const link = amazonLink || "[order now]";
  const audience = opts.audience || targetAudience || "readers";
  const topicLine = opts.topic ? `This week's focus: ${opts.topic}.` : "";
  const quote = opts.relatedQuote || `"The gap between where you are and where you want to be is smaller than you think." — ${author}, ${title}`;

  return [
    {
      title: opts.topic ? `Reflection: ${opts.topic}` : "The Clarity You've Been Waiting For",
      teaching: `${topicLine}\n\nEvery ${audience} reaches a moment where the next step isn't clear — where the map runs out and instinct has to take over.\n\nIn "${title}," ${author} explores what happens in that liminal space: the place between who you were and who you're becoming. It's uncomfortable territory. But it's also where the most important growth happens.\n\nClarity, it turns out, doesn't arrive before the action. It arrives because of it. The authors and creators who build lasting impact aren't those who had all the answers first — they're the ones who moved, adjusted, and kept going.\n\nThis week's invitation: take one small action you've been waiting to feel ready for.`,
      reflectionQuestions: `1. What decision have you been postponing until you "feel ready"?\n2. What's the real cost of waiting?\n3. What would you do this week if you weren't afraid of getting it wrong?`,
      relatedQuote: quote,
      socialCaption: `${opts.topic ? `On ${opts.topic}: ` : ""}Clarity doesn't come before the step. It comes from the step. This week's reflection from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}The clarity you've been waiting for\n\nHey,\n\nI want to share something with you this week.\n\n${topicLine}\n\nSo many ${audience} tell me they're waiting for clarity before they move forward. I used to be the same way.\n\nHere's what I've learned: clarity is a result, not a prerequisite.\n\nRead this week's full reflection in "${title}" — ${link}\n\nUntil next week,\n${author}`,
      promotionalCta: `Explore this theme further in "${title}" — available at ${link}`,
    },
    {
      title: opts.topic ? `On ${opts.topic}: What Nobody Tells You` : "What Nobody Tells You About the Creative Middle",
      teaching: `${topicLine}\n\nThe beginning of any creative project is exciting. The end is celebratory. But the middle?\n\nThe middle is where most people quit.\n\nIn "${title}," ${author} writes about the long, quiet, unglamorous middle — the part that doesn't make it into the launch posts or the success stories. The part where the original vision has faded but the finish line isn't yet visible.\n\nThis is where character is built. Not at the launch. Not in the reviews. In the middle, when nobody's watching and the momentum feels like it's gone.\n\nIf you're in a middle right now: you're not behind. You're in the part that makes the rest possible.`,
      reflectionQuestions: `1. Where are you in the middle of something important right now?\n2. What would it look like to recommit to that thing today?\n3. Who is one person in your network who is also in a "middle" and could use some encouragement?`,
      relatedQuote: opts.relatedQuote || `"The people who finish are not always the most talented. They're the ones who decided the middle was worth enduring." — ${author}, ${title}`,
      socialCaption: `If you're in a creative "middle" right now — this week's reflection from "${title}" is for you. Link in bio.`,
      emailVersion: `Subject: For everyone in the difficult middle\n\nHey,\n\n${topicLine}\n\nI want to talk to you directly today if you're in the middle of something and questioning whether to keep going.\n\nYou should keep going.\n\nHere's why I believe that — from "${title}": ${link}\n\n${author}`,
      promotionalCta: `"${title}" — the book for ${audience} who are still in the middle. Get it at ${link}`,
    },
    {
      title: opts.topic ? `The Truth About ${opts.topic}` : "Your Story Is Already Worth Telling",
      teaching: `${topicLine}\n\nThere's a belief that stops more ${audience} than any external obstacle: the belief that your story isn't interesting enough.\n\nToo ordinary. Too similar to others'. Not dramatic enough.\n\nIn "${title}," ${author} confronts this directly. The most resonant stories aren't the most unusual — they're the most honest. The ones that say, without performance or apology, "this is exactly what happened to me, and here's what I learned."\n\nReadership is built on recognition. Readers don't follow authors who are above them. They follow authors who have been where they are.`,
      reflectionQuestions: `1. What part of your story have you been discounting or minimizing?\n2. Who would be helped by hearing the honest version of that story?\n3. What's one piece of your experience you've never written or spoken about publicly?`,
      relatedQuote: opts.relatedQuote || `"Your most ordinary story is someone else's most extraordinary map." — ${author}, ${title}`,
      socialCaption: `Your story doesn't need to be unusual to matter. It needs to be honest. From "${title}" by ${author} — link in bio.`,
      emailVersion: `Subject: Your story is already enough\n\nHey,\n\n${topicLine}\n\nI want to tell you something I wish someone had told me earlier:\n\nYour story is already worth telling.\n\nThe chapter in "${title}" on this has stayed with more readers than any other. Read it here: ${link}\n\n${author}`,
      promotionalCta: `Find your voice in "${title}" — available at ${link}`,
    },
    {
      title: opts.topic ? `Building Momentum Around ${opts.topic}` : "Building Momentum When You Feel Stuck",
      teaching: `${topicLine}\n\nMomentum isn't a feeling. It's a practice.\n\nThis is one of the most counterintuitive insights in "${title}" — and one that has consistently changed the way readers approach their work.\n\nWe wait for momentum before we move. But momentum is actually produced by movement. Even small, imperfect movement.\n\nFor ${audience} specifically, this means: don't wait for the perfect strategy, the perfect audience, or the perfect moment. Ship something. Publish something. Say the thing you've been drafting and redrafting. The feedback you get from imperfect action will teach you more than any planning session.`,
      reflectionQuestions: `1. What have you been "preparing" to do that you could actually do this week?\n2. What's the smallest version of that action you could take today?\n3. What's one thing you've shipped recently that taught you something unexpected?`,
      relatedQuote: opts.relatedQuote || `"Momentum is not the reward for starting. It is the result of starting." — ${author}, ${title}`,
      socialCaption: `Momentum is a practice, not a feeling. This week's reflection from "${title}" — link in bio.`,
      emailVersion: `Subject: Stop waiting for momentum — here's how to build it\n\nHey,\n\n${topicLine}\n\nIf you've been feeling stuck, I want to share something practical with you today from "${title}."\n\nMomentum doesn't arrive before you start. It arrives because you started.\n\nFull reflection: ${link}\n\n${author}`,
      promotionalCta: `Get unstuck with "${title}" — order at ${link}`,
    },
    {
      title: opts.topic ? `Consistency and ${opts.topic}` : "The Underrated Power of Consistency",
      teaching: `${topicLine}\n\nEveryone talks about strategy. Very few people talk about consistency.\n\nIn "${title}," ${author} makes the case that consistency — even imperfect, inconsistent consistency — is the real differentiator for long-term success.\n\nNot the brilliant launch. Not the viral moment. The quiet, sustained output of someone who decided that showing up mattered more than showing off.\n\nThis isn't a permission slip to be mediocre. It's a permission slip to stop waiting until you're "ready" and start building the body of work that will, eventually, speak for itself.\n\nThe ${audience} who build lasting audiences and impact are almost always the most consistent ones — not the most talented.`,
      reflectionQuestions: `1. Where in your creative or professional life are you most inconsistent?\n2. What would it look like to show up consistently in that area for the next 30 days?\n3. What systems or habits would make that consistency easier?`,
      relatedQuote: opts.relatedQuote || `"Talent gets you in the door. Consistency keeps you in the room." — ${author}, ${title}`,
      socialCaption: `Consistency beats brilliance. Every time. This week's reflection from "${title}" — link in bio.`,
      emailVersion: `Subject: The unsexy strategy that actually works\n\nHey,\n\n${topicLine}\n\nI'm going to keep this short this week because the principle I want to share is simple:\n\nConsistency wins.\n\nNot inspiration. Not strategy. Consistent, sustained effort.\n\nWhy I believe this — and how I've seen it play out with readers of "${title}": ${link}\n\n${author}`,
      promotionalCta: `"${title}" is the book for ${audience} playing the long game — ${link}`,
    },
  ];
}

// ─── Faith-based templates ────────────────────────────────────────────────────

function getFaithTemplates(book: BookRecord, opts: DevotionalOpts): DevotionalTemplate[] {
  const { title, authorName: author, amazonLink, blurb, targetAudience } = book;
  const link = amazonLink || "[order now]";
  const audience = opts.audience || targetAudience || "believers";
  const topicLine = opts.topic ? `This week's theme: ${opts.topic}.` : "";

  const SCRIPTURES = [
    "Jeremiah 29:11 — 'For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.'",
    "Isaiah 43:19 — 'See, I am doing a new thing! Now it springs up; do you not perceive it? I am making a way in the wilderness and streams in the wasteland.'",
    "Romans 8:28 — 'And we know that in all things God works for the good of those who love him, who have been called according to his purpose.'",
    "Philippians 4:13 — 'I can do all this through him who gives me strength.'",
    "2 Timothy 1:7 — 'For the Spirit God gave us does not make us timid, but gives us power, love and self-discipline.'",
    "Proverbs 3:5-6 — 'Trust in the Lord with all your heart and lean not on your own understanding; in all your ways submit to him, and he will make your paths straight.'",
    "Psalm 37:4 — 'Take delight in the Lord, and he will give you the desires of your heart.'",
    "Ephesians 2:10 — 'For we are God's handiwork, created in Christ Jesus to do good works, which God prepared in advance for us to do.'",
    "Matthew 5:14-16 — 'You are the light of the world. A town built on a hill cannot be hidden... let your light shine before others.'",
    "Joshua 1:9 — 'Have I not commanded you? Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.'",
    "Habakkuk 2:2 — 'Write down the revelation and make it plain on tablets so that a herald may run with it.'",
    "Galatians 6:9 — 'Let us not become weary in doing good, for at the proper time we will reap a harvest if we do not give up.'",
  ];

  const scriptureRef = opts.scripture || SCRIPTURES[0];

  const templates: DevotionalTemplate[] = [
    {
      title: opts.topic ? `Walking in Your Calling: ${opts.topic}` : "Walking in Your True Identity",
      scriptureRef: scriptureRef,
      teaching: `${topicLine}\n\nSo often we allow the voices of our past — the failures, the rejections, the moments we felt unseen — to define who we are today. But God's word declares something radically different about your identity.\n\nIn "${title}," ${author} unpacks the truth that your identity is not found in what you've done or what has been done to you. It is rooted in the unchanging character of the God who made you.\n\nWhen we learn to stand in that identity — not the identity given to us by our circumstances, but the one spoken over us before we were born — everything changes. The way we speak, the way we move through the world, the risks we dare to take.\n\nYou were not created to shrink. You were created to occupy the full space of your calling.`,
      reflectionQuestions: `1. Whose voice has had the loudest influence on how you see yourself?\n2. What would change if you fully believed God's word was written specifically for you?\n3. Is there an area of your life where you are living below the identity God has given you?`,
      prayer: opts.relatedQuote
        ? `Father, thank You for this truth: "${opts.relatedQuote}" Help me to walk in that truth today. In Jesus' name, Amen.`
        : `Father, today I choose to release every label that was placed on me that was never from You. I receive the identity You have always spoken over my life. Help me to walk in that truth today, even when my feelings say otherwise. In Jesus' name, Amen.`,
      relatedQuote: opts.relatedQuote || `"Your story is not a mistake — it is the very thing that will set someone else free." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}You were not created to carry the labels others placed on you. Today's devotional from "${title}" is a reminder of who you actually are. Link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}You are not who they said you were\n\nFriend,\n\n${topicLine}\n\nI want to speak directly to something today. You are not who they said you were. You are not your worst moment. You are not your unfinished story.\n\nIn "${title}," I share the journey of discovering an identity that no circumstance could shake. Today's devotional is the first step.\n\nRead it here: ${link}\n\nWalking with you,\n${author}`,
      promotionalCta: `Get the full story in "${title}" — available now at ${link}`,
    },
    {
      title: opts.topic ? `When Purpose Meets ${opts.topic}` : "When Purpose Hides in Pain",
      scriptureRef: opts.scripture || SCRIPTURES[2],
      teaching: `${topicLine}\n\nThere is a moment in every calling where the path runs directly through a valley you would never have chosen.\n\nFor ${author}, that valley became the birthplace of "${title}." And if you've ever wondered whether your suffering has a purpose, today's devotional is for you.\n\nGod does not waste pain. He does not ignore our tears or dismiss our seasons of loss. What He does — what only He can do — is work all of it together for a good that we cannot yet see from where we're standing.\n\nThe testimony you will one day carry was forged in the fire you are currently standing in. Don't leave before the miracle happens.`,
      reflectionQuestions: `1. What is the most painful chapter of your story that you still struggle to see purpose in?\n2. How have you seen God redeem a difficult situation in the past?\n3. What would it mean to trust God's goodness in your current season?`,
      prayer: `God, I will not pretend that this season is easy. But I choose to trust that You are working — even now, even here. Take this pain and make it into something that brings hope to someone else. I surrender this chapter to You. Amen.`,
      relatedQuote: opts.relatedQuote || `"What the enemy meant for harm, God has already redeemed for your good." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}Your painful chapters are not the end of your story. This week's devotional from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}What God does with your pain\n\nFriend,\n\n${topicLine}\n\nI know some of you are in a painful season right now. I see you.\n\nGod does not waste pain. He is working, even now.\n\nRead today's full devotional: ${link}\n\nWith hope,\n${author}`,
      promotionalCta: `Read more in "${title}" — order your copy at ${link}`,
    },
    {
      title: opts.topic ? `The Courage to Step Into ${opts.topic}` : "The Courage to Step Forward",
      scriptureRef: opts.scripture || SCRIPTURES[1],
      teaching: `${topicLine}\n\nFaith is not the absence of fear. It is the decision to move forward anyway.\n\nOne of the most powerful themes in "${title}" is the invitation to step forward before you feel ready — before the path is fully clear, before everyone believes in you, before you have all the answers.\n\nGod specializes in making ways in wildernesses. He is not waiting for your circumstances to line up perfectly before He moves on your behalf. He is calling you to move first, in trust, and watch what He does next.\n\nThe new thing He is doing in your life requires you to release the old thing you've been holding onto.`,
      reflectionQuestions: `1. What is God calling you toward that requires courage you don't yet feel?\n2. What are you holding onto from your past that is preventing you from stepping into your future?\n3. What would your first step of faith look like this week?`,
      prayer: `Lord, give me the courage to step forward even when I cannot see the full path. I trust that You are making a way. I release what was and reach toward what is to come. Lead me, and I will follow. Amen.`,
      relatedQuote: opts.relatedQuote || `"Faith is not the absence of fear — it is the decision to move forward anyway." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}What if the thing you've been waiting to feel ready for is the very thing God is waiting for you to start? This week's devotional — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}God is making a way right now\n\nFriend,\n\n${topicLine}\n\nWhat step have you been postponing because you didn't feel ready?\n\nIn "${title}," I explore how God's greatest moves often begin with someone's smallest act of courage.\n\nToday's devotional is your invitation to take that step: ${link}\n\nStepping forward with you,\n${author}`,
      promotionalCta: `Discover more in "${title}" — get your copy at ${link}`,
    },
    {
      title: opts.topic ? `Your Voice and ${opts.topic}` : "Your Voice Was Made for This",
      scriptureRef: opts.scripture || SCRIPTURES[4],
      teaching: `${topicLine}\n\nThe world is full of voices. But there is a shortage of authentic ones.\n\nIn a season where everyone is performing, curating, and projecting, the most powerful thing you can offer is the unguarded truth of your own story.\n\n"${title}" is a call to recover your voice — not the polished, presentable version, but the real one that has been shaped by real experience, real faith, and real transformation.\n\nWhen you speak from that place, something shifts in the room. People don't just hear information — they recognize truth. And truth carries the kind of authority that no credential can manufacture.`,
      reflectionQuestions: `1. In what areas of your life have you been holding back your true voice?\n2. Who in your sphere of influence needs to hear your story?\n3. What is one way you can use your voice more authentically this week?`,
      prayer: `God, release the timidity that has silenced me. Fill me with the courage to speak what is true, to share what is real, and to trust that my voice — exactly as it is — is what someone needs to hear. Amen.`,
      relatedQuote: opts.relatedQuote || `"The journey to purpose begins with a single step of courage." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}Your authentic voice is your most powerful ministry tool. This week's devotional from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}The world needs your real voice\n\nFriend,\n\n${topicLine}\n\nI wrote "${title}" because I spent years believing my voice wasn't worthy of being heard.\n\nIf you've ever felt that way, today's devotional is written for you: ${link}\n\nCheering for you,\n${author}`,
      promotionalCta: `Order "${title}" and find your voice — available at ${link}`,
    },
    {
      title: opts.topic ? `Trusting God's Timing with ${opts.topic}` : "Trusting God's Timing",
      scriptureRef: opts.scripture || SCRIPTURES[5],
      teaching: `${topicLine}\n\nOne of the most difficult disciplines in the life of a believer is learning to trust God's timing — especially when the thing you're waiting for is the very thing you feel called to do.\n\nIn "${title}," ${author} explores the difference between God's delays and God's denials. The two look identical from the outside. The difference is only visible in hindsight.\n\nBut here is what we know: the timing that seems wrong from your vantage point is already perfect from His. The gap between where you are and where you sense you should be is not evidence of abandonment. It is often the training ground for everything that comes next.\n\nWhat you cultivate in the waiting becomes the foundation for what you build in the open.`,
      reflectionQuestions: `1. Where are you most tempted to rush ahead of God's timing right now?\n2. What gifts, character, or wisdom might God be building in you in this waiting season?\n3. How has a past delay ultimately served your growth or calling?`,
      prayer: `Lord, I confess that waiting is hard. I want to move faster than You are leading me. But I choose today to trust Your timing over my urgency. Help me to use this season well. Amen.`,
      relatedQuote: opts.relatedQuote || `"God's delays are not His denials — they are His preparations." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}God's timing is not our timing. And that's actually good news. Today's devotional from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}Why the wait isn't what you think\n\nFriend,\n\n${topicLine}\n\nIf you're in a waiting season, today's devotional from "${title}" is specifically for you.\n\nGod's delays are not His denials.\n\nRead more: ${link}\n\nBelieving with you,\n${author}`,
      promotionalCta: `"${title}" — for ${audience} in every season of the journey. Order at ${link}`,
    },
    {
      title: opts.topic ? `Finding Rest in ${opts.topic}` : "The Discipline of Rest",
      scriptureRef: opts.scripture || SCRIPTURES[6],
      teaching: `${topicLine}\n\nWe live in a culture that has turned productivity into a virtue and rest into laziness. But Scripture tells a different story.\n\nIn "${title}," ${author} reclaims the theology of rest — not as the absence of activity, but as the practice of trust. To rest is to declare: I don't have to carry this alone.\n\nFor many ${audience}, the most radical act of faith is not doing more. It is learning to put it down. To stop striving. To trust that the God who started this work in you will be faithful to complete it.\n\nThe most sustainable ministry, business, or creative practice is built by people who know how to stop. Who have made peace with the limits of a human body and a finite day.`,
      reflectionQuestions: `1. What are you currently carrying that you need to release to God?\n2. What does intentional rest look like in your specific season?\n3. How might your leadership or creativity improve if you prioritized rest?`,
      prayer: `Father, I release the pressure to produce, to perform, and to prove myself to everyone watching. I choose the rest You offer — the kind that restores my soul and renews my strength. Teach me how to stop and trust. Amen.`,
      relatedQuote: opts.relatedQuote || `"The most productive thing you can do is learn when to stop." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}Rest isn't a reward for working hard enough. It's an act of faith. This week's devotional from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}Permission to rest\n\nFriend,\n\n${topicLine}\n\nThis week I want to give you something you may not have given yourself lately: permission to rest.\n\nNot because you've earned it. Because you need it. And because God designed you for it.\n\nFrom "${title}": ${link}\n\nResting with you,\n${author}`,
      promotionalCta: `"${title}" — a book for ${audience} who are ready to build sustainably. Order at ${link}`,
    },
    {
      title: opts.topic ? `The Anointing on ${opts.topic}` : "The Anointing on Your Story",
      scriptureRef: opts.scripture || SCRIPTURES[7],
      teaching: `${topicLine}\n\nThere are stories that inform and stories that transform. The difference is not in the writing — it is in the anointing.\n\nIn "${title}," ${author} explores what it means to write, speak, and create from a place of divine appointment — not self-promotion. The authors and leaders who produce content that genuinely changes lives are not always the most skilled. They are often the most surrendered.\n\nWhen you place your work in God's hands before you place it in the world's hands, something shifts. The strategy matters less. The platform matters less. Because what God anoints, He also amplifies.\n\nYour job is not to force your message into every room. Your job is to be faithful to what He's placed inside you, and trust that He will place it in the right hands at the right time.`,
      reflectionQuestions: `1. Are you creating from a place of gifting and surrender, or from anxiety and comparison?\n2. What would it look like to release the outcome of your work to God?\n3. How do you discern when a creative opportunity is Spirit-led versus self-driven?`,
      prayer: `Lord, I consecrate my creative work to You today. Let everything I produce carry the weight of Your anointing — not my effort. May it reach the people who need it most, not just the people I am trying to impress. Amen.`,
      relatedQuote: opts.relatedQuote || `"What God anoints, He amplifies. Stop trying to do His job." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}What God anoints, He amplifies. Your job is faithfulness — not virality. This week's devotional from "${title}" — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}The anointing that changes everything\n\nFriend,\n\n${topicLine}\n\nI want to talk to you today about something most authors and creatives don't talk about:\n\nThe difference between content that performs and content that transforms.\n\nIt's not strategy. It's anointing.\n\nRead more in "${title}": ${link}\n\nCreating with you,\n${author}`,
      promotionalCta: `"${title}" — for every ${audience} called to create with Kingdom purpose. Order at ${link}`,
    },
    {
      title: opts.topic ? `Community and ${opts.topic}` : "You Were Not Made to Do This Alone",
      scriptureRef: opts.scripture || SCRIPTURES[11],
      teaching: `${topicLine}\n\nOne of the most persistent myths in creative and ministry culture is the myth of the lone genius. The idea that greatness is achieved in isolation. That needing people is a sign of weakness.\n\nBut Scripture paints a different picture. The leaders who changed history did it in community — surrounded by people who prayed, challenged, supported, and walked alongside them.\n\nIn "${title}," ${author} addresses the isolation that so many ${audience} carry. The feeling of having a calling that no one around you quite understands. The loneliness of leadership.\n\nYou were not made to carry this alone. And the sooner you build the right community around your work, the farther and faster your message will go.`,
      reflectionQuestions: `1. Who are the two or three people in your life who truly understand your calling?\n2. What would it look like to invest more intentionally in that community?\n3. Is there someone in your network who is isolated in their calling that you could reach out to this week?`,
      prayer: `Father, bring the right people into my life for this season of my calling. Help me to be the kind of person who is safe to journey with — honest, humble, and committed to the growth of others as much as my own. Amen.`,
      relatedQuote: opts.relatedQuote || `"Your calling was never meant to be a solo assignment." — ${author}, ${title}`,
      socialCaption: `${topicLine ? topicLine + " " : ""}You were not made to carry your calling alone. This week's devotional from "${title}" is for every leader who has been doing it solo — link in bio.`,
      emailVersion: `Subject: ${opts.topic ? opts.topic + " — " : ""}You weren't made to do this alone\n\nFriend,\n\n${topicLine}\n\nI want to say something to every ${audience} who has been carrying their calling in isolation:\n\nYou don't have to.\n\nThis week's devotional from "${title}" is about building the community your calling requires: ${link}\n\nIn it with you,\n${author}`,
      promotionalCta: `Find your community in the pages of "${title}" — order at ${link}`,
    },
  ];

  // If a topic was provided, prepend a custom topic-specific template
  if (opts.topic && opts.topic.length > 2) {
    const customTemplate: DevotionalTemplate = {
      title: `A Devotional on ${opts.topic}`,
      scriptureRef: opts.scripture || SCRIPTURES[Math.floor(Math.random() * SCRIPTURES.length)],
      teaching: `This week we're focusing on ${opts.topic} — a theme that runs throughout "${title}" by ${author}.\n\n${blurb || ""}\n\nScripture speaks powerfully about ${opts.topic}. When we look at what God's word says, we find not just comfort but clear direction for how to navigate this area of our lives.\n\nThe practical application: begin by naming where you are right now in relation to ${opts.topic}. Don't dress it up. Don't minimize it. Just name it honestly before God — and then bring it to the wisdom of His word.`,
      reflectionQuestions: `1. What does ${opts.topic} look like in your life right now?\n2. What does Scripture say about this that challenges or encourages you?\n3. What is one concrete step you can take this week in response to this teaching?`,
      prayer: opts.relatedQuote
        ? `Lord, as ${author} writes: "${opts.relatedQuote}" — let this truth about ${opts.topic} anchor me this week. Amen.`
        : `Lord, I bring ${opts.topic} before You today. I ask for Your wisdom, Your peace, and Your direction. Help me to see this area of my life through Your eyes. Amen.`,
      relatedQuote: opts.relatedQuote || `"${opts.topic} is not a detour from your purpose — it is part of it." — ${author}, ${title}`,
      socialCaption: `This week's devotional is on ${opts.topic} — from "${title}" by ${author}. Link in bio.`,
      emailVersion: `Subject: A devotional on ${opts.topic}\n\nFriend,\n\nThis week I want to share a devotional specifically on ${opts.topic} — a theme that has come up again and again in conversations with readers of "${title}."\n\n${blurb || ""}\n\nRead the full devotional: ${link}\n\n${author}`,
      promotionalCta: `Explore ${opts.topic} further in "${title}" — available at ${link}`,
    };
    return [customTemplate, ...templates];
  }

  return templates;
}

export default router;
