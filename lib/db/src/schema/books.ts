import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const booksTable = pgTable("books", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull(),
  title: text("title").notNull(),
  authorName: text("author_name").notNull(),
  description: text("description"),
  genre: text("genre"),
  targetAudience: text("target_audience"),
  tone: text("tone"),
  amazonLink: text("amazon_link"),
  keywords: text("keywords"),
  blurb: text("blurb"),
  keyQuotes: text("key_quotes"),
  launchDate: text("launch_date"),
  coverImageUrl: text("cover_image_url"),
  manuscriptUrl: text("manuscript_url"),
  manuscriptStatus: text("manuscript_status").notNull().default("none"),
  optimizationScore: integer("optimization_score"),
  campaignPhase: text("campaign_phase"),
  contentMode: text("content_mode"),
  brandVoice: text("brand_voice"),
  brandVoiceCustomInstructions: text("brand_voice_custom_instructions"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBookSchema = createInsertSchema(booksTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBook = z.infer<typeof insertBookSchema>;
export type Book = typeof booksTable.$inferSelect;
