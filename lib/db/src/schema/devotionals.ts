import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const devotionalsTable = pgTable("devotionals", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull(),
  title: text("title").notNull(),
  scriptureRef: text("scripture_ref"),
  teaching: text("teaching").notNull(),
  reflectionQuestions: text("reflection_questions"),
  prayer: text("prayer"),
  relatedQuote: text("related_quote"),
  socialCaption: text("social_caption"),
  emailVersion: text("email_version"),
  promotionalCta: text("promotional_cta"),
  weekNumber: integer("week_number"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDevotionalSchema = createInsertSchema(devotionalsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDevotional = z.infer<typeof insertDevotionalSchema>;
export type Devotional = typeof devotionalsTable.$inferSelect;
