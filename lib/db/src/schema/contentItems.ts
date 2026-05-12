import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const contentItemsTable = pgTable("content_items", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull(),
  contentType: text("content_type").notNull(),
  platform: text("platform").notNull(),
  content: text("content").notNull(),
  hashtags: text("hashtags"),
  callToAction: text("call_to_action"),
  score: integer("score"),
  isApproved: boolean("is_approved").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  scheduledDate: text("scheduled_date"),
  recommendedFormat: text("recommended_format"),
  calendarDate: text("calendar_date"),
  scoreBreakdown: jsonb("score_breakdown"),
  scoreExplanation: text("score_explanation"),
  rewriteHistory: jsonb("rewrite_history"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertContentItemSchema = createInsertSchema(contentItemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertContentItem = z.infer<typeof insertContentItemSchema>;
export type ContentItem = typeof contentItemsTable.$inferSelect;
