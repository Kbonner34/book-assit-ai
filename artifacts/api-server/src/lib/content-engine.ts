// ─── Types ───────────────────────────────────────────────────────────────────

export interface ScoreBreakdown {
  hookStrength: number;
  emotionalImpact: number;
  clarity: number;
  audienceFit: number;
  ctaStrength: number;
  shareability: number;
  seoStrength?: number;
  faithAlignment?: number;
  overall: number;
  working: string[];
  improve: string[];
  nextAction: string;
}

export interface RewriteHistoryEntry {
  label: string;
  content: string;
  savedAt: string;
}

export interface ContentCtx {
  title: string;
  author: string;
  blurb: string;
  audience: string;
  link: string;
  genre: string;
  tone: string;
  keywords: string[];
  topic?: string;
  category?: string;
  mode: string;
  phase: string;
  description: string;
}

export type BookRecord = {
  title: string; authorName: string; genre?: string | null; tone?: string | null;
  amazonLink?: string | null; blurb?: string | null; targetAudience?: string | null;
  keywords?: string | null; description?: string | null; campaignPhase?: string | null;
  contentMode?: string | null; brandVoice?: string | null; brandVoiceCustomInstructions?: string | null;
};

export type GeneratedContent = {
  body: string; hashtags: string; cta: string; score: number; format: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export function buildTags(ctx: ContentCtx, extras: string[]): string {
  const base = ctx.mode === "faith_based"
    ? ["Faith", "ChristianAuthor", "ChristianBooks"]
    : ["AuthorLife", "IndieAuthor", "BookMarketing"];
  const titleTag = ctx.title.replace(/[^a-zA-Z0-9]/g, "");
  return ["#" + titleTag, ...base.map(t => "#" + t), ...extras.map(t => "#" + t)].slice(0, 9).join(" ");
}

export function buildContext(book: BookRecord, mode: string, topic?: string, category?: string): ContentCtx {
  const keywords = (book.keywords ?? "").split(/[,\s]+/).filter(Boolean);
  return {
    title: book.title, author: book.authorName,
    blurb: book.blurb || `${book.title} is written for ${book.targetAudience || "readers"} who are ready for what comes next.`,
    audience: book.targetAudience || "readers",
    link: book.amazonLink || "[link in bio]",
    genre: book.genre || "Nonfiction",
    tone: book.tone || "Conversational",
    keywords, topic, category, mode,
    phase: book.campaignPhase || "published",
    description: book.description || book.blurb || "",
  };
}

// ─── Brand Voice ──────────────────────────────────────────────────────────────

export function applyBrandVoice(content: string, brandVoice?: string | null, customInstructions?: string | null): string {
  if (!brandVoice && !customInstructions) return content;

  const OPENERS: Record<string, string[]> = {
    "bold_and_direct": ["Let me be direct:", "Here's the truth, unfiltered:", "No softening this:"],
    "warm_and_personal": ["Something I want to share with you:", "From where I'm sitting:", "I need to say this plainly:"],
    "inspirational": ["This one's for the ones who are still in it:", "Keep reading — this is for you:", "Today's thought, for whoever needs it:"],
    "teaching_focused": ["Here's a lesson that took me years to learn:", "What I know to be true:", "The thing no one teaches you:"],
    "storytelling": ["Let me tell you something that happened:", "This started as a private moment:", "A story first — then the point:"],
    "devotional": ["Today's word is for someone specific:", "What Scripture keeps bringing me back to:", "A quiet reminder for today:"],
    "professional": ["Worth sharing with your network:", "A professional note on this:", "From my experience working in this space:"],
    "sales_focused": ["The result is real:", "Here's what actually moves the needle:", "This is what changes outcomes:"],
  };

  const voiceKey = (brandVoice || "").toLowerCase().replace(/\s+/g, "_");
  const openerList = OPENERS[voiceKey];
  if (!openerList) return content;

  const opener = openerList[Math.floor(Math.random() * openerList.length)];
  const lines = content.split("\n");
  const firstNonBlank = lines.findIndex(l => l.trim().length > 5 && !l.startsWith("[") && !l.match(/^(Platform|Type):/));
  if (firstNonBlank >= 0) lines.splice(firstNonBlank, 0, opener, "");
  return lines.join("\n");
}

// ─── Scoring ──────────────────────────────────────────────────────────────────

export function scoreContent(
  content: string, platform: string, contentType: string, mode: string, book: BookRecord
): ScoreBreakdown {
  const lower = content.toLowerCase();
  const lines = content.split("\n").filter(l => l.trim().length > 0);
  const firstLine = lines[0] || "";
  const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 8);

  // Hook strength
  let hookStrength = 4;
  if (/^["""']/.test(firstLine)) hookStrength += 2;
  if (firstLine.includes("?")) hookStrength += 2;
  if (/^(I |Here|Most|The |What|Why|How|If |Let|Three|One |Two )/i.test(firstLine)) hookStrength += 1;
  if (/never|truth|secret|honest|afraid|scared|real|uncomfortable|almost didn't/i.test(firstLine)) hookStrength += 2;
  if (firstLine.length < 70) hookStrength += 1;
  hookStrength = Math.min(10, hookStrength);

  // Emotional impact
  const emotionalWords = ["fear", "love", "hope", "hurt", "afraid", "brave", "honest", "vulnerable",
    "real", "heart", "soul", "healing", "broken", "whole", "free", "struggle", "transform", "finally",
    "relief", "clarity", "peace", "enough", "worthy", "seen", "heard", "alone", "together"];
  const emotionalHits = emotionalWords.filter(w => lower.includes(w)).length;
  let emotionalImpact = Math.min(10, 3 + emotionalHits * 1.2);
  if (/\bI\b/.test(content)) emotionalImpact = Math.min(10, emotionalImpact + 1);
  emotionalImpact = Math.round(emotionalImpact);

  // Clarity
  const avgLen = sentences.reduce((a, s) => a + s.length, 0) / Math.max(sentences.length, 1);
  let clarity = avgLen < 80 ? 9 : avgLen < 120 ? 7 : avgLen < 160 ? 5 : 4;
  const paragraphs = content.split(/\n\n+/).length;
  if (paragraphs > 2) clarity = Math.min(10, clarity + 1);
  clarity = Math.min(10, clarity);

  // Audience fit
  let audienceFit = 4;
  const audience = (book.targetAudience || "").toLowerCase();
  if (audience && audience.split(" ").some(w => w.length > 3 && lower.includes(w))) audienceFit += 2;
  const kws = (book.keywords || "").toLowerCase().split(/[,\s]+/).filter(k => k.length > 3);
  audienceFit += Math.min(3, kws.filter(k => lower.includes(k)).length);
  if (lower.includes(book.title.toLowerCase())) audienceFit = Math.min(10, audienceFit + 1);
  audienceFit = Math.min(10, audienceFit);

  // CTA strength
  const ctaWords = ["link in bio", "order now", "get your copy", "grab it", "order at", "reply",
    "comment", "save this", "share this", "tap", "click", "go get", "go grab"];
  const ctaHits = ctaWords.filter(p => lower.includes(p)).length;
  let ctaStrength = Math.min(10, 2 + ctaHits * 2);
  if (/\[link\]|\[link in bio\]/i.test(lower)) ctaStrength = Math.max(2, ctaStrength - 2); // placeholder = weak
  if (/\.$/.test(content.trim())) ctaStrength = Math.min(10, ctaStrength + 1);

  // Shareability
  let shareability = 4;
  if (content.includes("?")) shareability += 1;
  if (/save|share|tag|comment|reply|drop your|tell me/i.test(content)) shareability += 2;
  if (content.includes("#")) shareability += 1;
  if (emotionalHits > 2) shareability += 1;
  if (/you've been|you are not alone|for you|this is for/i.test(lower)) shareability += 1;
  shareability = Math.min(10, shareability);

  // SEO (blogs only)
  let seoStrength: number | undefined;
  if (contentType === "blog_post") {
    seoStrength = 2;
    if (/SEO TITLE:/i.test(content)) seoStrength += 2;
    if (/META DESCRIPTION:/i.test(content)) seoStrength += 2;
    if (/SECTION \d|---|\bINTRO:/i.test(content)) seoStrength += 2;
    if (/KEYWORDS?:/i.test(content)) seoStrength += 1;
    if (kws.filter(k => lower.includes(k)).length > 1) seoStrength += 1;
    seoStrength = Math.min(10, seoStrength);
  }

  // Faith alignment (faith-based only)
  let faithAlignment: number | undefined;
  if (mode === "faith_based") {
    faithAlignment = 2;
    if (/\d+:\d+|proverbs|psalm|isaiah|john|romans|philippians|ephesians|corinthians|hebrews|matthew|luke/i.test(content)) faithAlignment += 3;
    if (/prayer|amen|lord|god\b|faith\b|grace|holy spirit|blessing|scripture|verse/i.test(lower)) faithAlignment += 2;
    if (/devotional|reflection|meditation/i.test(lower)) faithAlignment += 2;
    if (/for someone|who needs to hear|quiet reminder/i.test(lower)) faithAlignment += 1;
    faithAlignment = Math.min(10, faithAlignment);
  }

  // Overall
  const applicable = [hookStrength, emotionalImpact, clarity, audienceFit, ctaStrength, shareability,
    ...(seoStrength !== undefined ? [seoStrength] : []),
    ...(faithAlignment !== undefined ? [faithAlignment] : [])];
  const overall = Math.round(applicable.reduce((a, b) => a + b, 0) / applicable.length * 10);

  // Explanations
  const scoreMap: Record<string, number> = {
    "Hook Strength": hookStrength, "Emotional Impact": emotionalImpact, "Clarity": clarity,
    "Audience Fit": audienceFit, "CTA Strength": ctaStrength, "Shareability": shareability,
    ...(seoStrength !== undefined ? { "SEO Strength": seoStrength } : {}),
    ...(faithAlignment !== undefined ? { "Faith Alignment": faithAlignment } : {}),
  };
  const sorted = Object.entries(scoreMap).sort((a, b) => b[1] - a[1]);
  const working = sorted.slice(0, 2).map(([k, v]) => `${k} (${v}/10)`);
  const improve = sorted.slice(-2).reverse().map(([k, v]) => `${k} (${v}/10) — room to grow`);

  const worstKey = sorted[sorted.length - 1][0];
  const actionMap: Record<string, string> = {
    "Hook Strength": "Rewrite the hook",
    "Emotional Impact": "Make more emotional",
    "Clarity": "Make shorter",
    "Audience Fit": "Less AI-generated",
    "CTA Strength": "Strengthen CTA",
    "Shareability": "Make more viral",
    "SEO Strength": "Make more professional",
    "Faith Alignment": "Add scripture",
  };

  return { hookStrength, emotionalImpact, clarity, audienceFit, ctaStrength, shareability,
    seoStrength, faithAlignment, overall, working, improve, nextAction: actionMap[worstKey] || "Optimize This" };
}

// ─── Content Improver ─────────────────────────────────────────────────────────

const IMPROVEMENT_HOOKS_IG = [
  "I almost didn't write this.",
  "Here's something I don't usually say out loud:",
  "The chapter that broke me open is the one readers mention most.",
  "I've been asked about this more times than I can count.",
  "Three years ago, this would have scared me to post.",
];

const FAITH_SCRIPTURES = [
  "Jeremiah 29:11 — \"For I know the plans I have for you,\" declares the LORD, \"plans to prosper you and not to harm you.\"",
  "Proverbs 3:5-6 — Trust in the LORD with all your heart and lean not on your own understanding.",
  "Isaiah 43:19 — See, I am doing a new thing! Now it springs up; do you not perceive it?",
  "Philippians 4:13 — I can do all this through him who gives me strength.",
  "Romans 8:28 — And we know that in all things God works for the good of those who love him.",
  "Psalm 46:10 — Be still, and know that I am God.",
  "Ephesians 3:20 — Now to him who is able to do immeasurably more than all we ask or imagine.",
  "Lamentations 3:22-23 — Great is his faithfulness; his mercies are new every morning.",
];

export function improveContent(
  content: string,
  improvementType: string,
  ctx: ContentCtx
): string {
  const paragraphs = content.split(/\n\n+/);
  const allLines = content.split("\n");
  const firstPara = paragraphs[0] || "";
  const rest = paragraphs.slice(1).join("\n\n");
  const lastPara = paragraphs[paragraphs.length - 1] || "";
  const bodyParas = paragraphs.slice(1, -1).join("\n\n");

  switch (improvementType) {

    case "make_shorter": {
      // Keep hook (first para), one key body point, CTA (last para)
      const body = paragraphs.slice(1, -1).map(p => {
        const sentences = p.split(/(?<=[.!?])\s+/);
        return sentences.slice(0, 2).join(" ");
      }).filter(Boolean).slice(0, 1).join("\n\n");
      const result = [firstPara, body, lastPara].filter(Boolean).join("\n\n");
      return result + "\n\n" + (content.includes("#") ? content.split("\n").find(l => l.startsWith("#")) || "" : "");
    }

    case "make_longer": {
      const backstory = `Before I wrote "${ctx.title}", I spent a long time looking for a book that got it right for ${ctx.audience}. Something specific. Something honest. Something that didn't talk around the hard parts.\n\nI couldn't find one. So I wrote it.`;
      const meansPara = `Here's what that means in practice: ${ctx.blurb}`;
      return [firstPara, backstory, meansPara, bodyParas, lastPara].filter(Boolean).join("\n\n");
    }

    case "make_more_emotional": {
      const opener = `Something I don't say enough:\n\nWriting "${ctx.title}" cost me something. It asked me to be honest about things I'd kept private for a long time.\n\nBut here's what I've learned: the most vulnerable chapters are always the most needed ones.`;
      const closer = `\n\nIf this lands for you — you're exactly who this was written for. You're not behind. You're not too late. You're right on time.`;
      return [opener, content.trim(), closer].join("\n\n");
    }

    case "make_more_bold": {
      let result = content
        .replace(/you might/gi, "you will")
        .replace(/could be/gi, "is")
        .replace(/perhaps/gi, "")
        .replace(/\bmaybe\b/gi, "")
        .replace(/consider/gi, "do")
        .replace(/try to/gi, "")
        .replace(/some people/gi, "most people")
        .replace(/order your copy/gi, "order it now")
        .replace(/today\./gi, "Today. Not later.");
      const boldOpener = `No softening this. No hedging.\n\n`;
      const boldCloser = `\n\nStop overthinking it. Get the book.`;
      return boldOpener + result.trim() + boldCloser;
    }

    case "make_more_professional": {
      const authorityLine = `Over the course of building "${ctx.title}", I've spoken with hundreds of ${ctx.audience}. The pattern I kept seeing was consistent:\n\nThe ones who moved forward weren't the most talented. They were the most honest.`;
      const professionalFrame = `\n\n---\nFor professionals and leaders in the ${ctx.genre} space: this is worth your time.`;
      return [authorityLine, content.trim(), professionalFrame].join("\n\n");
    }

    case "make_more_inspirational": {
      const aspirational = `Imagine a version of yourself that has already done the thing you keep putting off.\n\nThat person didn't find extra courage. They just decided that the wait was costing them more than the risk.\n\n"${ctx.title}" was written for the moment between deciding and doing.`;
      const closer = `\n\nThat version of you is closer than you think.`;
      return [aspirational, content.trim(), closer].join("\n\n");
    }

    case "make_more_devotional": {
      const scripture = FAITH_SCRIPTURES[Math.floor(Math.random() * FAITH_SCRIPTURES.length)];
      const devotionalFrame = `Scripture: ${scripture}\n\nTeaching:\n`;
      const reflection = `\n\nReflection:\nHow does this connect to where you are right now? What is God inviting you to trust Him with today?\n\nPrayer:\nLord, meet us here — in the questions, in the waiting, in the work. Give us clarity, courage, and peace. Amen.`;
      return devotionalFrame + content.trim() + reflection;
    }

    case "make_more_viral": {
      const viralHook = `Stop. Read this slowly.\n\n`;
      const engagement = `\n\nIf this hit you — share it. Someone in your network needs to see this today.\n\nDrop a "🙌" below if you needed this today.`;
      const viralCta = `\n\nSave this post and come back to it next time you need a reminder.`;
      return viralHook + content.trim() + engagement + viralCta;
    }

    case "rewrite_hook": {
      const newHooks = [
        `Here's the thing nobody warned me about when writing "${ctx.title}":`,
        `I almost deleted this before posting.`,
        `The question I get asked most often as the author of "${ctx.title}" is: "How did you know this was the right book to write?"`,
        `Three years ago, I sat across from a ${ctx.audience} who said something that stayed with me for months.`,
        `If you've been waiting for a sign to read this — this is it.`,
        `Most ${ctx.audience} never admit this. But it's the most common thing I hear.`,
        `"${ctx.title}" started with one question I couldn't stop asking.`,
        `This is the chapter I rewrote four times before I got it right.`,
      ];
      const hook = newHooks[Math.floor(Math.random() * newHooks.length)];
      // Replace the first paragraph with the new hook
      return [hook, ...paragraphs.slice(1)].join("\n\n");
    }

    case "strengthen_cta": {
      const strongCtas: Record<string, string> = {
        Instagram: `Tap the link in my bio right now. "${ctx.title}" is there. It's waiting for you.`,
        LinkedIn: `Order your copy at ${ctx.link}. If this post added value, the book will do more. I'd love to hear what you think.`,
        TikTok: `Link in bio. Go. You've been circling this for a while. This is the book.`,
        Facebook: `Order at ${ctx.link} — and if you read it, come back and tell me what stayed with you.`,
        "Twitter/X": `${ctx.link} — read it this weekend.`,
        Pinterest: `Find "${ctx.title}" at ${ctx.link}. Save this pin for later.`,
        Email: `Hit reply and tell me: what question have you been carrying the longest? Then order the book. It's my best attempt at an answer: ${ctx.link}`,
        _default: `Order "${ctx.title}" at ${ctx.link}. Don't save this for later — go now.`,
      };
      const platform = ctx.topic || "_default";
      const cta = strongCtas[platform] ?? strongCtas["_default"];
      // Remove old CTA lines and replace
      const withoutOldCta = paragraphs.slice(0, -1).join("\n\n");
      return withoutOldCta + "\n\n" + cta;
    }

    case "add_storytelling": {
      const story = `Three months ago, I was sitting with a ${ctx.audience} — someone who had been carrying the same question for years without a clear answer.\n\nShe didn't need more advice. She needed someone to name the thing she already knew.\n\nThat conversation is why "${ctx.title}" exists.`;
      return [story, content.trim()].join("\n\n");
    }

    case "add_scripture": {
      const scripture = FAITH_SCRIPTURES[Math.floor(Math.random() * FAITH_SCRIPTURES.length)];
      const scriptureBlock = `\n\n${scripture}\n\nThis is the verse I kept coming back to while writing "${ctx.title}". It's not decoration — it's the foundation.`;
      return content.trim() + scriptureBlock;
    }

    case "remove_scripture": {
      return content
        .split("\n")
        .filter(line =>
          !/\d+:\d+/i.test(line) &&
          !/^(Proverbs|Psalm|Isaiah|John|Romans|Philippians|Ephesians|Corinthians|Hebrews|Matthew|Luke|Acts|Jeremiah|Genesis|Galatians)\b/i.test(line.trim()) &&
          !/^(Prayer:|Scripture:|Amen\.?$)/i.test(line.trim()) &&
          !/\bamen\b/i.test(line)
        )
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }

    case "less_ai_generated": {
      let result = content
        // Contractions
        .replace(/\bit is\b/g, "it's")
        .replace(/\bI am\b/g, "I'm")
        .replace(/\byou are\b/g, "you're")
        .replace(/\bthey are\b/g, "they're")
        .replace(/\bwe are\b/g, "we're")
        .replace(/\bcannot\b/g, "can't")
        .replace(/\bwill not\b/g, "won't")
        .replace(/\bdo not\b/g, "don't")
        .replace(/\bdoes not\b/g, "doesn't")
        .replace(/\bhave not\b/g, "haven't")
        .replace(/\bhas not\b/g, "hasn't")
        // Remove overused AI phrases
        .replace(/\bdelve into\b/gi, "explore")
        .replace(/\bleverage\b/gi, "use")
        .replace(/\bgame-changer\b/gi, "something real")
        .replace(/\btransformative journey\b/gi, "real change")
        .replace(/\bfast-paced world\b/gi, "the world we're actually living in")
        .replace(/\bI am pleased to announce\b/gi, "I'm sharing something")
        .replace(/\bnow available\b/gi, "out now")
        .replace(/\bunlock your potential\b/gi, "do the work you know you need to do")
        .replace(/\bmust-read\b/gi, "worth your time")
        .replace(/\bin today's\b/gi, "right now,")
        .replace(/\bI hope this helps\b/gi, "I mean every word of this")
        .replace(/\bpursuant to\b/gi, "based on")
        .replace(/\butilize\b/gi, "use");

      // Add personal admission if it's a caption/post
      if (!result.includes("honestly") && !result.includes("Honestly") && !result.includes("I almost")) {
        const admission = "Honestly — writing this still gets me.";
        const paraArr = result.split(/\n\n+/);
        if (paraArr.length > 1) {
          paraArr.splice(1, 0, admission);
          result = paraArr.join("\n\n");
        }
      }

      return result;
    }

    default:
      return content;
  }
}

// ─── Auto-Optimize ────────────────────────────────────────────────────────────

export function optimizeContent(content: string, score: ScoreBreakdown, ctx: ContentCtx): string {
  const catMap: Record<string, string> = {
    hookStrength: "rewrite_hook",
    emotionalImpact: "make_more_emotional",
    clarity: "make_shorter",
    audienceFit: "less_ai_generated",
    ctaStrength: "strengthen_cta",
    shareability: "make_more_viral",
    seoStrength: "make_more_professional",
    faithAlignment: "add_scripture",
  };

  // Find 2 weakest categories
  const categories: [string, number][] = [
    ["hookStrength", score.hookStrength],
    ["emotionalImpact", score.emotionalImpact],
    ["audienceFit", score.audienceFit],
    ["ctaStrength", score.ctaStrength],
    ["shareability", score.shareability],
  ];
  if (score.seoStrength !== undefined) categories.push(["seoStrength", score.seoStrength]);
  if (score.faithAlignment !== undefined) categories.push(["faithAlignment", score.faithAlignment]);
  categories.sort((a, b) => a[1] - b[1]);

  let result = content;
  const toApply = categories.slice(0, 2).map(([k]) => catMap[k]).filter(Boolean);
  for (const type of toApply) {
    result = improveContent(result, type, ctx);
  }
  return result;
}

// ─── History helper ───────────────────────────────────────────────────────────

export function addToHistory(
  current: RewriteHistoryEntry[] | null | undefined,
  oldContent: string,
  label: string
): RewriteHistoryEntry[] {
  const history: RewriteHistoryEntry[] = Array.isArray(current) ? [...current] : [];
  const entry: RewriteHistoryEntry = { label, content: oldContent, savedAt: new Date().toISOString() };
  history.push(entry);
  return history.slice(-10); // keep last 10
}

// ─── Writing Quality Helpers ──────────────────────────────────────────────────

/**
 * Remove all bracket placeholders from generated text and clean up residual
 * whitespace, robotic transitions, and AI-isms before showing to the user.
 */
export function naturalPass(text: string): string {
  // Keep structural script markers [HOOK], [CTA], etc. — remove content placeholders
  const structuralMarkers = /^(HOOK|CTA|BUILD|SCENE|VALUE|STORY|REVEAL|VO|B-ROLL|CUT TO|TITLE CARD|END CARD|TALKING HEAD|SCENE IDEA)/i;
  let result = text.replace(/\[([^\]\n]{1,80})\]/g, (match, inner) => {
    return structuralMarkers.test(inner.trim()) ? match : "";
  });

  // Remove lines that became empty after placeholder removal
  result = result
    .split("\n")
    .map(line => line.trim() === "" ? "" : line)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  // Smooth out robotic openers and AI-isms
  result = result
    .replace(/In today's fast-paced world,?\s*/gi, "Right now, ")
    .replace(/Now more than ever,?\s*/gi, "")
    .replace(/It('s| is) important to note that\s*/gi, "")
    .replace(/It goes without saying that\s*/gi, "")
    .replace(/As we (all )?know,?\s*/gi, "")
    .replace(/I am pleased to announce\b/gi, "I'm sharing")
    .replace(/\bNow available\b/gi, "Out now")
    .replace(/\bdelve into\b/gi, "explore")
    .replace(/\bleverage\b/gi, "use")
    .replace(/\bgame-changer\b/gi, "real difference")
    .replace(/\btransformative journey\b/gi, "real change")
    .replace(/\bsynergy\b/gi, "connection")
    .replace(/\bparadigm shift\b/gi, "shift")
    .replace(/\bunlock your potential\b/gi, "do the work you know you need to do")
    .replace(/\bmust-read\b/gi, "worth your time");

  return result.trim();
}

/**
 * Return the book's core idea in a varied way — avoid repeating the same
 * blurb string multiple times in one piece of content.
 */
function varyBlurb(ctx: ContentCtx, variant: number): string {
  const b = ctx.blurb || "";
  const d = ctx.description && ctx.description !== b ? ctx.description : "";
  const kw = ctx.keywords[0] || "";
  const audience = ctx.audience;
  const title = ctx.title;

  const pool = [
    b,
    d || `"${title}" gives ${audience} specific language for the shift they've been trying to make — without the theory that usually gets in the way.`,
    `The work in "${title}" isn't abstract. It's the kind of honest that actually holds when things get difficult.`,
    `For ${audience} who've been circling the same questions: "${title}" was written for that exact season.`,
    kw ? `At its core, "${title}" is about ${kw} — and what it actually takes to move forward when the usual approaches haven't held.` : b,
  ].filter(Boolean);

  return pool[variant % pool.length];
}

/**
 * Derive a specific insight from book context — used in place of placeholders
 * like [specific gap from book] or [the thing most books skip over].
 */
function synthesizeInsight(ctx: ContentCtx, angle: "gap" | "solution" | "resistance" | "action" | "truth"): string {
  const kw1 = ctx.keywords[0] || ctx.audience;
  const kw2 = ctx.keywords[1] || "this work";
  const audience = ctx.audience;
  const title = ctx.title;

  switch (angle) {
    case "gap":
      return `Most content in the ${kw1} space tells ${audience} what to do. What it rarely gives them is language for the moment before — when they know something needs to change but can't quite name what it is. That's the gap "${title}" was built to close.`;
    case "solution":
      return `What the "${title}" framework offers isn't another set of steps. It's a way of seeing your situation clearly enough that the right move becomes obvious — rather than something you have to argue yourself into.`;
    case "resistance":
      return `The hardest part of any real change isn't the action. It's the moment before, when you're deciding whether to trust what you've been observing — or keep deferring to the version of events that's kept you comfortable. ${audience} know this feeling better than most.`;
    case "action":
      return `Name the real pattern — not the symptom you've been managing.\n→ Separate what you know from the story you've been telling about it.\n→ Take the smallest possible honest action before the end of this week. Not because it solves everything — because it proves to you that movement is possible.`;
    case "truth":
      return `The ${audience} who actually moved forward weren't the most talented or the most resourced. They were the ones willing to name what wasn't working — and stop defending why it made sense to stay. That's a different kind of courage. "${title}" was written for it.`;
  }
}

// ─── Generation Engine ────────────────────────────────────────────────────────

export function generateContent(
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
  const result = fn(ctx, seed);
  if (!result) return null;
  // Apply naturalness pass to all generated content
  return { ...result, body: naturalPass(result.body) };
}

type GenFn = (ctx: ContentCtx, seed: number) => GeneratedContent;

const GENERATORS: Record<string, Record<string, GenFn>> = {

  Instagram: {
    caption: (ctx, seed) => {
      const topic = ctx.topic || "the thing you keep circling back to";
      const variants: string[] = [
        `I almost didn't write this post.\n\nBut then I thought about every ${ctx.audience} who's been carrying ${topic} for longer than they should have to.\n\n"${ctx.title}" isn't a perfect book. It's an honest one.\n\n${ctx.blurb}\n\nTap the link in my bio. It's there when you're ready.`,

        `Three years ago, I was looking for a book that didn't talk around the hard parts.\n\nI couldn't find one. So I wrote "${ctx.title}".\n\nFor ${ctx.audience} who are done with advice that sounds good but doesn't actually hold.\n\n${ctx.link}`,

        `The chapter that broke me open while writing "${ctx.title}" is the one readers bring up most.\n\nNot because it's the most polished. Because it's the most true.\n\n${ctx.blurb}\n\nLink in bio.`,

        `Here's what I've stopped pretending:\n\n${topic.charAt(0).toUpperCase() + topic.slice(1)} doesn't fix itself when you just push through harder.\n\nIt changes when you finally have the right language for it.\n\n"${ctx.title}" is that language, for ${ctx.audience} who are ready to stop guessing.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["Bookstagram", "ReadersOfInstagram", "CurrentlyReading"]),
        cta: "Tap the link in bio.",
        score: 83, format: "carousel",
      };
    },

    quote_graphic: (ctx, seed) => {
      const faithQuotes = [
        `"Your most painful chapter may be someone else's most needed map." — ${ctx.author}`,
        `"The version of you that hesitates is not the version of you that was meant to lead." — ${ctx.author}`,
        `"Stop waiting to feel ready. Readiness comes after the step, not before it." — ${ctx.author}`,
        `"Your story doesn't disqualify you — it's the exact thing that qualifies you." — ${ctx.author}`,
        `"God doesn't call the equipped. He equips the called." — ${ctx.author}, ${ctx.title}`,
      ];
      const generalQuotes = [
        `"The book that changes you isn't the one that tells you what you want to hear." — ${ctx.author}`,
        `"The gap between knowing and doing is closed by honesty, not information." — ${ctx.author}`,
        `"Every reader who finds your book finds a part of themselves they've been looking for." — ${ctx.author}`,
        `"Write the book you needed when you were five years behind where you are now." — ${ctx.author}`,
        `"Clarity isn't a gift. It's something you decide to pursue." — ${ctx.author}, ${ctx.title}`,
      ];
      const quotes = ctx.mode === "faith_based" ? faithQuotes : generalQuotes;
      const body = ctx.topic ? `"${ctx.topic}" — ${ctx.author}, ${ctx.title}` : pick(quotes, seed);
      return {
        body,
        hashtags: buildTags(ctx, ["QuoteOfTheDay", "AuthorQuote", "BookWisdom"]),
        cta: "Save this and share it with someone who needs it.",
        score: 78, format: "quote_graphic",
      };
    },

    teaching_point: (ctx, seed) => {
      const topic = ctx.topic || "what it actually takes to make the shift you've been trying to make";
      const variants: string[] = [
        `A teaching from "${ctx.title}" that I keep coming back to:\n\nMost ${ctx.audience} don't have a knowledge problem. They have a language problem.\n\nThey know something is off. They can't name it precisely. And you can't change what you can't name.\n\nHere's the language "${ctx.title}" gives you for ${topic}:\n\n→ Name the real obstacle, not the symptom\n→ Separate the story you've told yourself from the facts\n→ Identify the smallest possible honest action\n\nThat's it. That's the whole framework.\n\nLink in bio if you want the full version.`,

        `The lesson inside "${ctx.title}" about ${topic} that changed everything for me:\n\n${ctx.blurb}\n\nMost people try to fix this by gathering more information. But more information isn't the answer when the issue is how you're interpreting what you already know.\n\nSave this. It'll make more sense after you've read the book.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["TeachingMoment", "BookWisdom", "LessonsLearned"]),
        cta: "Save this post.",
        score: 85, format: "carousel",
      };
    },

    reader_reflection: (ctx, seed) => {
      const topic = ctx.topic || "the moment you realized something had to change";
      const variants: string[] = [
        `A question I keep asking every ${ctx.audience} I meet:\n\nWhat's the one thing you've known for a long time — but haven't let yourself fully act on yet?\n\nDrop your answer below. I read every single one.\n\n("${ctx.title}" is my attempt to answer this for the people I couldn't reach individually.)`,

        `Real talk for ${ctx.audience} on here:\n\nWhen was the last time you read something that genuinely changed how you saw ${topic}?\n\nNot just inspired you. Actually shifted the way you think.\n\nThat's what I was trying to write when I wrote "${ctx.title}".\n\nDid I get there? Reply and tell me.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["ReaderCommunity", "AuthorQ", "BookDiscussion"]),
        cta: "Comment below — I want to hear your story.",
        score: 82, format: "text_post",
      };
    },

    behind_the_book: (ctx, seed) => {
      const variants: string[] = [
        `The real reason I wrote "${ctx.title}":\n\nIt wasn't strategic. It wasn't planned.\n\nI kept meeting ${ctx.audience} who had the same ache — and no map to answer it.\n\n${ctx.blurb}\n\nThat's the book I wish someone had handed me when I was in the middle of it. So I wrote it for the people still in the middle.`,

        `What I didn't expect about writing "${ctx.title}":\n\nI thought the hard part would be the writing.\n\nIt was the honesty.\n\nEvery chapter asked me to be more specific than I was comfortable being. More vulnerable than I'd planned.\n\nI think that's exactly why it's the book it is. The discomfort is the point.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["BehindTheBook", "AuthorStory", "WritingJourney"]),
        cta: "Tell me in the comments: what made you pick this up?",
        score: 88, format: "text_post",
      };
    },

    storytelling: (ctx, seed) => {
      const topic = ctx.topic || "what it means to finally let yourself be honest";
      const variants: string[] = [
        `Let me tell you about the moment "${ctx.title}" stopped being an idea and became a book I had to write.\n\nIt was a conversation with a ${ctx.audience} who'd been carrying ${topic} for a decade. She wasn't asking for more advice. She was asking if there was a book that actually understood what she was dealing with.\n\nI told her I'd write it.\n\nThis is that book.\n\n${ctx.link}`,

        `There's a story in "${ctx.title}" I almost cut.\n\nIt felt too personal. Too close to things I hadn't fully worked through yet.\n\nMy editor read it and said: "This is the chapter people will read twice."\n\nShe was right.\n\n${ctx.blurb}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["Storytelling", "AuthorLife", "TrueStory"]),
        cta: "The full story is in the book.",
        score: 90, format: "text_post",
      };
    },

    evergreen: (ctx, seed) => {
      const variants: string[] = [
        `Months later, I'm still recommending "${ctx.title}" to every ${ctx.audience} I meet.\n\nNot because I wrote it — because I keep seeing it do what it was supposed to do.\n\n${ctx.blurb}\n\nGet it: ${ctx.link}`,

        `Some books are for a moment. "${ctx.title}" is for the full season.\n\nIf you're a ${ctx.audience} who's been in the thick of it — this one doesn't just tell you what to do. It helps you see it differently.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["EvergreenContent", "BookRecommendation", "MustRead"]),
        cta: "Order your copy.",
        score: 75, format: "text_post",
      };
    },

    announcement: (ctx, _seed) => ({
      body: `It's here.\n\n"${ctx.title}" is out — and if you've been waiting for a book that talks directly to ${ctx.audience} without talking around the hard parts:\n\n${ctx.blurb}\n\nGet it at: ${ctx.link}`,
      hashtags: buildTags(ctx, ["NewRelease", "BookLaunch", "JustDropped"]),
      cta: "Order now and tag a friend who needs this.", score: 80, format: "text_post",
    }),
  },

  Facebook: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the questions you've been carrying the longest";
      const variants: string[] = [
        `I want to share something with this community today.\n\n"${ctx.title}" isn't a book about having it all figured out. It's about ${topic} — and what happens when you stop pretending you're fine with not having an answer.\n\n${ctx.blurb}\n\nI'd be grateful if you shared this with someone who needs it.\n\nOrder: ${ctx.link}`,

        `Something I've been thinking about this week:\n\nThe ${ctx.audience} who make real progress aren't the ones who push hardest. They're the ones who finally stop and ask the right question.\n\n"${ctx.title}" was written around that question.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["FacebookReads", "BookClub"]),
        cta: "Click to order.",
        score: 77, format: "text_post",
      };
    },

    teaching_point: (ctx, seed) => ({
      body: `A teaching from "${ctx.title}" I keep sharing in private conversations — putting it here now:\n\n${synthesizeInsight(ctx, "gap")}\n\nThe practical shift:\n1. Identify the pattern — not the symptom you've been managing\n2. Name it out loud, without defending why it makes sense\n3. Take the smallest honest action today — before you've fully figured out the rest\n\nShare this with one ${ctx.audience} in your network who needs to hear it.`,
      hashtags: buildTags(ctx, ["FacebookWisdom", "BookLesson"]),
      cta: "Share this with someone who needs it.", score: 80, format: "text_post",
    }),

    reader_reflection: (ctx, _seed) => ({
      body: `I want to hear from you.\n\nIf you've read "${ctx.title}" — what stayed with you?\n\nAnd if you haven't — what's the question you've been sitting with the longest?\n\nDrop it in the comments. I'm listening.`,
      hashtags: buildTags(ctx, ["ReaderConversation", "AuthorConnect"]),
      cta: "Leave your thoughts below.", score: 83, format: "text_post",
    }),

    behind_the_book: (ctx, _seed) => ({
      body: `I want to be transparent about what writing "${ctx.title}" actually cost me.\n\nIt asked me to revisit things I'd carefully filed away. To go public about things I'd kept private for years.\n\nI'm glad I did. Not because it was comfortable — it wasn't — but because the ${ctx.audience} who've read it keep telling me: this is the one that named it.\n\nIf it sounds like your kind of reading: ${ctx.link}`,
      hashtags: buildTags(ctx, ["AuthorStory", "BehindTheBook"]),
      cta: "Follow for more from the book.", score: 84, format: "text_post",
    }),

    announcement: (ctx, _seed) => ({
      body: `"${ctx.title}" is officially here — and I wanted this community to know first.\n\nThis is a book for ${ctx.audience} who are done with advice that almost applies. It was written specifically to name the thing most books keep talking around.\n\nNo filler. No theory that doesn't hold. Just the honest version of what I've seen work.\n\nOrder: ${ctx.link}`,
      hashtags: buildTags(ctx, ["BookLaunch", "NewBook"]),
      cta: "Order and share with your community.", score: 82, format: "text_post",
    }),
  },

  LinkedIn: {
    post: (ctx, seed) => {
      const topic = ctx.topic || "the intersection of lived experience and genuine authority";
      const variants: string[] = [
        `Something I've learned from hundreds of conversations with ${ctx.audience}:\n\nThe thing holding most people back isn't a skills gap or a knowledge gap.\n\nIt's a honesty gap.\n\nThey know what needs to change. They haven't been willing to say it plainly.\n\nThat insight drove every chapter of "${ctx.title}."\n\n${ctx.blurb}\n\n${ctx.link}`,

        `Writing "${ctx.title}" taught me something that changed how I work with ${ctx.audience}:\n\nThe most effective people aren't the ones with the most expertise. They're the ones most willing to tell the truth about what isn't working.\n\nThat willingness is learnable. And "${ctx.title}" is my attempt to show how.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["Leadership", "ProfessionalDevelopment", "Nonfiction"]),
        cta: "Connect with me. I'd love to hear your thoughts after reading.",
        score: 87, format: "text_post",
      };
    },

    teaching_point: (ctx, _seed) => ({
      body: `3 counterintuitive lessons from "${ctx.title}" that apply directly to how ${ctx.audience} grow:\n\n1. Your most unconventional experience is your most compelling differentiator — not your credentials or your polish\n2. Clarity is a discipline, not a personality trait. It requires deliberate practice, not just intention\n3. The gap between knowing and doing isn't closed by more information — it's closed by honesty about what you've been avoiding\n\nWhich of these sits uncomfortably? That's usually the one worth the most time.`,
      hashtags: buildTags(ctx, ["ProfessionalGrowth", "Leadership", "ThoughtLeadership"]),
      cta: "Save this and share the lesson that resonated.", score: 91, format: "text_post",
    }),

    behind_the_book: (ctx, _seed) => ({
      body: `I want to be transparent about the research behind "${ctx.title}".\n\nI spent two years in conversation with ${ctx.audience} before I wrote a single chapter.\n\nNot because I wanted data. Because I wanted to understand the problem well enough to describe it in a way that finally felt true — not just accurate.\n\nThere's a difference. Most professional content lands on accurate. I was after something more useful than that.\n\n${ctx.link}`,
      hashtags: buildTags(ctx, ["AuthorJourney", "ResearchBehindTheBook"]),
      cta: "Follow for more context on the ideas behind the book.", score: 89, format: "text_post",
    }),
  },

  Threads: {
    post: (ctx, seed) => {
      const variants: string[] = [
        `The thing about "${ctx.title}" that surprised me most:\n\nThe chapter I fought hardest to cut is the one readers quote back to me most.\n\nTurns out the parts that feel most exposed are the parts people actually needed.`,

        `${ctx.topic ? `"${ctx.topic}" — ` : ""}I've been thinking about what makes a book actually land for ${ctx.audience}.\n\nIt's not the research. It's not the writing. It's whether the author was honest enough to say the uncomfortable thing.\n\n"${ctx.title}" is my attempt at that.`,

        `Hot take: the most personal books are always the most universal.\n\n"${ctx.title}" started as something I almost didn't share. It became the thing people tell me they've been waiting for.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["Books", "AuthorLife", "Threads"]),
        cta: "Link in bio.",
        score: 78, format: "text_post",
      };
    },

    reader_reflection: (ctx, _seed) => ({
      body: `Question for ${ctx.audience} on here:\n\nWhat's the one thing you wish someone had been direct with you about five years ago?\n\nIt's a theme in "${ctx.title}" — and I'm genuinely curious what yours is. Reply below.`,
      hashtags: buildTags(ctx, ["ReaderQ", "Threads"]),
      cta: "Reply below.", score: 80, format: "text_post",
    }),
  },

  "Twitter/X": {
    post: (ctx, seed) => {
      const variants: string[] = [
        `Most ${ctx.audience} have the experience. They don't yet have the language for it.\n\n"${ctx.title}" fixes that.\n\n${ctx.link}`,

        `${ctx.topic ? `"${ctx.topic}" ` : ""}Wrote "${ctx.title}" for the ${ctx.audience} who are done with advice that sounds right but doesn't hold.\n\n${ctx.link}`,

        `The chapter I fought hardest to include in "${ctx.title}" is the most-quoted one.\n\nLesson: the honest parts are always the necessary ones.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["Books", "AuthorTweet"]),
        cta: "Order your copy.",
        score: 74, format: "text_post",
      };
    },

    quote_graphic: (ctx, seed) => {
      const quotes = [
        `"The door you're most afraid to open usually leads to everything." — ${ctx.author}`,
        `"You don't need more information. You need a more honest question." — ${ctx.author}`,
        `"Expertise is overrated. Honesty is what actually moves people." — ${ctx.author}`,
        `"The wait is costing you more than the risk." — ${ctx.author}`,
      ];
      const body = ctx.topic ? `"${ctx.topic}" — ${ctx.author}` : pick(quotes, seed);
      return {
        body,
        hashtags: buildTags(ctx, ["AuthorQuote", "QuoteOfDay"]),
        cta: "Repost if this landed.",
        score: 75, format: "quote_graphic",
      };
    },
  },

  TikTok: {
    script: (ctx, seed) => {
      const topic = ctx.topic || `the real reason ${ctx.audience} feel stuck — and what actually changes it`;
      const variants: string[] = [
        `[HOOK — say directly to camera, fast energy]\n"Nobody talks about ${topic}. I'm going to."\n\n[SCENE IDEA — hold up book or show text on screen]\nI'm ${ctx.author}. I wrote "${ctx.title}" because I was tired of books that promised transformation but delivered theory.\n\n[VALUE — speak over text clips]\nHere's what the book is actually about:\n→ Why ${ctx.audience} keep hitting the same wall\n→ What "trying harder" is actually costing you\n→ The specific shift that changes the pattern\n\n[CTA — confident, direct]\n"Link in bio. Go get it. You've been looking for this one."`,

        `[HOOK]\n"If you're a ${ctx.audience}, stop scrolling. This is specifically for you."\n\n[BUILD]\nI wrote "${ctx.title}" after years of watching the same pattern repeat.\n\n${ctx.blurb}\n\n[VALUE]\nIt's not another motivational book. It's a map for ${ctx.audience} who are done circling.\n\n[CTA]\nLink in bio. Name a ${ctx.audience} in the comments who needs to see this.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["BookTok", "AuthorTikTok", "FYP", "BookRecommendation"]),
        cta: "Link in bio.",
        score: 91, format: "reel",
      };
    },

    storytelling: (ctx, _seed) => ({
      body: `[HOOK — text on screen while talking]\n"The chapter that almost broke me writing '${ctx.title}'."\n\n[STORY — conversational, walking or at desk]\nI wrote it, deleted it, rewrote it three times. It felt like too much. Like I was saying the part out loud that I'd spent years keeping internal.\n\nMy editor read it and said: "This is the one. Don't cut it."\n\n[REVEAL — slower, direct to camera]\nShe was right. That chapter is the most-quoted part of the whole book. Because it named something ${ctx.audience} knew but hadn't had language for.\n\nThat's the whole point of "${ctx.title}". Not to tell you something new. To give you words for what you already know.\n\n[CTA]\nLink in bio. You've been asking about this book. This is why I wrote it.`,
      hashtags: buildTags(ctx, ["BookTok", "AuthorStory", "FYP"]),
      cta: "Link in bio.", score: 93, format: "reel",
    }),
  },

  "YouTube Shorts": {
    script: (ctx, _seed) => ({
      body: `[TITLE CARD — bold text on screen]\n"Why ${ctx.audience} keep talking about '${ctx.title}'"\n\n[VO — warm, direct]\n"${ctx.author} didn't write this book to build a platform. ${ctx.author} wrote it because no one else had written this version of it yet — the honest one."\n\n[B-ROLL — book cover, author at desk or reading]\n\n[VO]\n"${synthesizeInsight(ctx, "gap")}"\n\n[CUT TO — direct to camera, conversational]\n\n[VO]\n"${synthesizeInsight(ctx, "truth")}"\n\n[END CARD]\n"${ctx.title}" by ${ctx.author} — Order at ${ctx.link}`,
      hashtags: buildTags(ctx, ["YouTubeShorts", "BookRecommendation", "ShortForm"]),
      cta: "Link below.", score: 86, format: "short_form_video",
    }),
  },

  Pinterest: {
    post: (ctx, seed) => {
      const variants: string[] = [
        `"${ctx.title}" by ${ctx.author}\n\nThe book ${ctx.audience} keep pressing into each other's hands.\n\nNot because it's the most polished — because it's the most honest.\n\n${ctx.genre} | For ${ctx.audience} who are ready to stop circling\n\nSave this for when you need it.`,

        `Books that actually change how you see things: "${ctx.title}" by ${ctx.author}.\n\n${ctx.genre} | Written for ${ctx.audience}\n\n${synthesizeInsight(ctx, "gap")}\n\nOrder at ${ctx.link}`,

        `If you're a ${ctx.audience} looking for a book that doesn't talk around the hard parts:\n\n"${ctx.title}" by ${ctx.author}\n\n${varyBlurb(ctx, 3)}\n\nSave this pin. Come back when you're ready.`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["BookRecommendation", "ReadingList", "BooksWorthReading"]),
        cta: "Save and share this one.",
        score: 72, format: "pin",
      };
    },
  },

  _default: {
    newsletter: (ctx, seed) => {
      const topic = ctx.topic || "something worth sitting with this week";
      const kw1 = ctx.keywords[0] || ctx.audience;
      const variants: string[] = [
        `Subject: ${ctx.topic ? `On ${ctx.topic}` : `Something I keep coming back to`}\n\nHey,\n\nI've been in a lot of conversations with ${ctx.audience} lately, and something keeps surfacing.\n\n${synthesizeInsight(ctx, "gap")}\n\nI wrote "${ctx.title}" because I couldn't find a book that dealt with this directly. Everything I found either oversimplified it or talked around it.\n\nIf you're in the middle of this right now — the link is ${ctx.link}. Reply and let me know what's resonating.\n\n${ctx.author}`,

        `Subject: The honest version\n\nHey,\n\nI want to try something different this week — no framework, no numbered list.\n\nJust the thing I keep saying in private that I don't say loudly enough:\n\n${synthesizeInsight(ctx, "resistance")}\n\nThat's what I was trying to write about in "${ctx.title}". Whether I got there — I'd love to know. Reply and tell me.\n\nAnd if you haven't read it yet: ${ctx.link}\n\n${ctx.author}`,

        `Subject: For ${ctx.audience} who are done waiting\n\nHey,\n\nQuick note this week.\n\nI've been thinking about what actually separates the ${ctx.audience} who move forward from the ones who stay in the same loop. It's not talent. It's not timing.\n\n${synthesizeInsight(ctx, "truth")}\n\n"${ctx.title}" is built around that observation. If you know someone who needs to hear this: ${ctx.link}\n\nAs always, I read every reply.\n\n${ctx.author}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: "",
        cta: "Reply and tell me your thoughts.",
        score: 84, format: "email",
      };
    },

    blog_post: (ctx, seed) => {
      const topic = ctx.topic || `What ${ctx.audience} Need to Know — and Why Most Advice Gets It Wrong`;
      const kws = ctx.keywords.slice(0, 4).join(", ");
      const kw1 = ctx.keywords[0] || ctx.audience;

      const introVariants = [
        `Something shifted in the way I talk about ${kw1 || topic} after I finished writing "${ctx.title}".\n\nNot because the research changed. Because I finally had language for what I'd been observing — and watching other ${ctx.audience} try to navigate — for years.\n\nThis post is my attempt to share the clearest version of that.`,

        `Here's what I've stopped believing about ${topic}:\n\nThat more information is the answer.\n\n${ctx.audience} don't struggle because they lack knowledge. They struggle because the frameworks they've been given don't actually fit their situation. This post is about the framework that does.`,

        `I wrote "${ctx.title}" after a long stretch of watching the same pattern repeat.\n\n${ctx.audience} who were smart, capable, and genuinely motivated — still stuck. Not from lack of effort, but because they were solving the wrong problem.\n\nThis post unpacks what I mean by that.`,
      ];

      const section1Variants = [
        synthesizeInsight(ctx, "gap"),
        `Here's the version of this conversation most people are having:\n\nWork harder. Be more consistent. Find the right strategy. Optimize your approach.\n\nIt's not bad advice. It's just advice built for a different problem than the one most ${ctx.audience} are actually dealing with. The issue isn't effort. It's clarity — specifically, clarity about what you're actually up against.`,
        `The conventional wisdom in the ${kw1 || ctx.audience} space tends to land on the same answer: do more, track more, optimize more. And there's a reason that advice keeps circulating — it sounds actionable.\n\nBut here's what it misses: the people who actually move forward aren't the ones who found the perfect system. They're the ones who finally named what was actually in the way.`,
      ];

      const section2Variants = [
        synthesizeInsight(ctx, "solution"),
        `What I've seen work — and this surprised me when I first noticed it — isn't a technique. It's a decision.\n\nThe ${ctx.audience} who shifted weren't following a better playbook. They were finally willing to be honest about what wasn't working and stop defending why it made sense.\n\nThat's the starting point that "${ctx.title}" was built around.`,
        synthesizeInsight(ctx, "truth"),
      ];

      const section3Variants = [
        synthesizeInsight(ctx, "action"),
        `Start here:\n→ Write down the thing you keep circling without directly addressing. That's your real obstacle — not the symptom you've been managing.\n→ Ask: "What would I do if I knew the answer was yes?" Notice the resistance that surfaces.\n→ Take one specific, honest action today. Not because it solves everything — because movement changes your relationship to the problem.`,
        `Three shifts worth making this week:\n\nFirst: stop trying to resolve the symptom and name the pattern underneath it. The symptom is what you've been managing. The pattern is what created it.\n\nSecond: give yourself permission to say out loud the thing you've been keeping internal. Unspoken clarity is still confusion.\n\nThird: act on what you already know. You probably know more than you've let yourself use.`,
      ];

      const v = seed % 3;
      const body = [
        `TITLE: ${topic}`,
        `SEO TITLE: ${topic} | ${ctx.author}`,
        `META DESCRIPTION: ${ctx.author}, author of "${ctx.title}", writes for ${ctx.audience} who are ready for something more honest than the usual advice. This post covers ${kw1 || topic} in specific, usable terms.`,
        ``,
        `INTRO:`,
        introVariants[v],
        ``,
        `---`,
        ``,
        `SECTION 1: Why the usual advice isn't landing`,
        section1Variants[v],
        ``,
        `---`,
        ``,
        `SECTION 2: What actually changes things`,
        section2Variants[v],
        ``,
        `---`,
        ``,
        `SECTION 3: Where to start`,
        section3Variants[v],
        ``,
        `---`,
        ``,
        `KEY TAKEAWAY:`,
        `The path forward rarely looks the way you imagined. But it always starts with the question you've been avoiding asking — and the honesty to sit with the real answer.`,
        ``,
        `---`,
        ``,
        `CTA:`,
        `If this hit close, "${ctx.title}" goes deeper. It's the full map — the tools, the stories, and the specific language that dozens of ${ctx.audience} have used to actually move.\n\nOrder at ${ctx.link}.`,
        ``,
        `KEYWORDS: ${kws || ctx.audience}`,
      ].join("\n");

      return {
        body,
        hashtags: buildTags(ctx, ["BlogPost", "AuthorBlog"]),
        cta: `Order "${ctx.title}" at ${ctx.link}`,
        score: 88, format: "blog",
      };
    },

    carousel_outline: (ctx, seed) => {
      const topic = ctx.topic || `What "${ctx.title}" is really about`;
      const kw1 = ctx.keywords[0] || ctx.audience;
      const v = seed % 3;

      const insight1Variants = [
        `Most ${ctx.audience} aren't stuck because they're not trying hard enough. They're stuck because they've been naming the wrong problem — and every solution built on a wrong diagnosis just makes the pattern worse.`,
        `The thing that looks like a motivation problem is almost always a clarity problem. You can't sustain effort toward something you haven't honestly defined.`,
        `Pushing harder on the wrong strategy doesn't accelerate progress — it deepens the rut. The first shift is diagnostic: what are you actually dealing with?`,
      ];

      const insight2Variants = [
        `What actually works isn't more discipline or a better system. It's the willingness to be honest — with yourself, out loud — about what you've been avoiding naming. That moment of honesty is where real movement begins.`,
        `The uncomfortable truth: the solution you've been looking for has been visible the whole time. What's kept it out of reach isn't information. It's the story you've been telling about why that particular move isn't available to you.`,
        `Every ${ctx.audience} I've talked to who actually moved forward said the same thing afterward: "I knew. I just wasn't ready to say it out loud." That readiness is a decision, not a feeling.`,
      ];

      const insight3Variants = [
        `Name the real obstacle — not the symptom. Ask: what would I do if I weren't afraid of the answer? Take that action today. Not because it solves everything. Because it proves that movement is possible.`,
        `One honest conversation you've been postponing. One decision you've been making by not making it. One thing you already know that you haven't let yourself act on yet. That's your starting point.`,
        `The smallest honest action beats the largest well-planned one that stays in your head. Start there — with what you already know, even if it's incomplete.`,
      ];

      const takeawayVariants = [
        varyBlurb(ctx, 2),
        `The path forward doesn't require more information. It requires more honesty about what the information you already have is actually telling you.`,
        `"${ctx.title}" was written for the ${ctx.audience} who are done with advice that almost fits — and ready for something that actually does.`,
      ];

      const body = [
        `CAROUSEL: ${topic}`,
        ``,
        `Slide 1 (Cover):`,
        `"${topic}"`,
        `From "${ctx.title}" — ${ctx.author}`,
        ``,
        `Slide 2: The real problem`,
        insight1Variants[v],
        ``,
        `Slide 3: Insight 1 — Name it precisely`,
        insight2Variants[v],
        ``,
        `Slide 4: Insight 2 — The shift no one talks about`,
        insight3Variants[v],
        ``,
        `Slide 5: Insight 3 — What changes everything`,
        synthesizeInsight(ctx, "resistance"),
        ``,
        `Slide 6: The real takeaway`,
        takeawayVariants[v],
        ``,
        `Slide 7 (CTA):`,
        `Get the full story. "${ctx.title}" — ${ctx.link}`,
        `Save this. Share it with one ${ctx.audience} who needs it.`,
      ].join("\n");

      return {
        body,
        hashtags: buildTags(ctx, ["Carousel", "AuthorInsights", "BookWisdom"]),
        cta: "Save this carousel.",
        score: 83, format: "carousel",
      };
    },

    evergreen: (ctx, seed) => {
      const variants: string[] = [
        `Still recommending "${ctx.title}" to every ${ctx.audience} I meet.\n\n${ctx.blurb}\n\nGet your copy: ${ctx.link}`,
        `Some books are for a moment. "${ctx.title}" is for the full season.\n\n${ctx.link}`,
      ];
      return {
        body: pick(variants, seed),
        hashtags: buildTags(ctx, ["EvergreenContent", "BookRecommendation"]),
        cta: "Order your copy today.",
        score: 74, format: "text_post",
      };
    },

    devotional: (ctx, seed) => {
      const scripture = FAITH_SCRIPTURES[Math.floor(Math.random() * FAITH_SCRIPTURES.length)];
      const kw1 = ctx.keywords[0] || "purpose";
      const teachingVariants = [
        `As ${ctx.audience}, we're often asked to lead before we feel ready, to speak before we feel certain, and to move before we can see the whole path.\n\nBut faith has never required complete clarity before the first step. It requires honesty — about where we are, what we're carrying, and what we've been afraid to bring into the light.\n\nThe themes in "${ctx.title}" return to this again and again: that the clarity we're looking for tends to come through the steps we've been hesitating to take, not before them.`,
        `There's a version of obedience that looks like waiting — and a version that looks like avoidance. They can feel identical from the inside.\n\nOne of the threads I kept returning to in "${ctx.title}" is how ${ctx.audience} learn to tell the difference. The answer, more often than not, isn't found in more prayer or more discernment. It's found in more honesty — about what we already know, and what we've been reluctant to act on.\n\nGod tends to honor the honest step, even when it's incomplete.`,
        `What does it mean to walk in truth when the path isn't clear?\n\nFor ${ctx.audience}, this question shows up constantly — in leadership, in relationships, in the quiet moments when you know something needs to change and you're not sure you're ready.\n\nThe invitation in "${ctx.title}" is not to manufacture certainty. It's to act faithfully on what you already know — and trust that the next thing will become visible once you move.`,
      ];
      return {
        body: `DEVOTIONAL: Walking in Truth\n\nScripture: ${scripture}\n\nTeaching:\n${teachingVariants[seed % 3]}\n\nReflection Questions:\n1. What has God been showing you lately that you haven't fully received yet?\n2. Where is fear disguising itself as wisdom in your life right now?\n3. Who in your community needs to hear what you've been keeping to yourself?\n\nPrayer:\nLord, give us the courage to be honest. Give us the discernment to name what we see clearly. And give us the peace to move when you say move — without waiting until we feel certain. Amen.\n\nFor the full book: ${ctx.link}`,
        hashtags: buildTags(ctx, ["Devotional", "FaithContent", "ChristianAuthor"]),
        cta: "Share this with someone who needs it today.",
        score: 87, format: "devotional",
      };
    },

    script: (ctx, seed) => {
      const topic = ctx.topic || `what most ${ctx.audience} have been told — and why it's not the full picture`;
      const scriptVariants = [
        `[HOOK]\n"Nobody talks about ${topic}. I'm going to."\n\n[BUILD]\nI wrote "${ctx.title}" because I was tired of the version of this conversation that sounds helpful but doesn't hold.\n\nHere's what actually changes things: ${synthesizeInsight(ctx, "solution")}\n\n[CTA]\n"${ctx.title}" — link in bio. It's the honest version.`,
        `[HOOK]\n"Here's the thing most ${ctx.audience} get wrong about ${topic}:"\n\n[BUILD]\n${synthesizeInsight(ctx, "gap")}\n\nThat's the insight behind "${ctx.title}". Written for the ${ctx.audience} who are done circling.\n\n[CTA]\n"Link in bio. Go get it."`,
      ];
      return {
        body: pick(scriptVariants, seed),
        hashtags: buildTags(ctx, ["VideoScript", "AuthorContent"]),
        cta: "Link in bio.", score: 80, format: "reel",
      };
    },
  },
};

function fallbackGenerator(ctx: ContentCtx, seed: number): GeneratedContent {
  const variants = [
    `"${ctx.title}" by ${ctx.author}\n\nWritten for ${ctx.audience} who are done with advice that almost fits.\n\n${synthesizeInsight(ctx, "gap")}\n\nOrder: ${ctx.link}`,
    `If you're a ${ctx.audience} who's been looking for the honest version of this conversation — "${ctx.title}" by ${ctx.author} was written for that.\n\n${varyBlurb(ctx, 1)}\n\nOrder here: ${ctx.link}`,
    `"${ctx.title}" — ${ctx.author}\n\n${synthesizeInsight(ctx, "truth")}\n\nGet your copy: ${ctx.link}`,
  ];
  return {
    body: pick(variants, seed),
    hashtags: buildTags(ctx, ["BookRecommendation", "AuthorLife"]),
    cta: "Order your copy today.", score: 65, format: "text_post",
  };
}

