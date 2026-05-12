import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const manuscriptAnalysisTable = pgTable("manuscript_analysis", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull(),
  status: text("status").notNull().default("pending"),
  chapterSummaries: text("chapter_summaries"),
  powerfulQuotes: text("powerful_quotes"),
  keyThemes: text("key_themes"),
  emotionalMoments: text("emotional_moments"),
  teachingPoints: text("teaching_points"),
  devotionalIdeas: text("devotional_ideas"),
  promotionalAngles: text("promotional_angles"),
  scriptureReferences: text("scripture_references"),
  discussionQuestions: text("discussion_questions"),
  prayerPoints: text("prayer_points"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertManuscriptAnalysisSchema = createInsertSchema(manuscriptAnalysisTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertManuscriptAnalysis = z.infer<typeof insertManuscriptAnalysisSchema>;
export type ManuscriptAnalysis = typeof manuscriptAnalysisTable.$inferSelect;
