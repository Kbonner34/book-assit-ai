import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const optimizationReportsTable = pgTable("optimization_reports", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().unique(),
  overallScore: integer("overall_score"),
  titleScore: integer("title_score"),
  blurbScore: integer("blurb_score"),
  keywordScore: integer("keyword_score"),
  descriptionScore: integer("description_score"),
  weaknesses: text("weaknesses"),
  opportunities: text("opportunities"),
  improvements: text("improvements"),
  optimizedDescription: text("optimized_description"),
  optimizedBlurb: text("optimized_blurb"),
  optimizedKeywords: text("optimized_keywords"),
  optimizedBio: text("optimized_bio"),
  pressRelease: text("press_release"),
  backCoverCopy: text("back_cover_copy"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertOptimizationReportSchema = createInsertSchema(optimizationReportsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertOptimizationReport = z.infer<typeof insertOptimizationReportSchema>;
export type OptimizationReport = typeof optimizationReportsTable.$inferSelect;
