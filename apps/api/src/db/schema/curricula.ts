import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type {
  CurriculumLevel,
  CurriculumModule,
  CurriculumSource,
} from "@starter/shared/types";
import { user } from "./user";

export const curricula = pgTable(
  "curricula",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    topic: varchar("topic", { length: 160 }).notNull(),
    level: varchar("level", { length: 32 })
      .$type<CurriculumLevel>()
      .notNull(),
    summary: text("summary").notNull(),
    modules: jsonb("modules").$type<CurriculumModule[]>().notNull(),
    sources: jsonb("sources")
      .$type<CurriculumSource[]>()
      .default([])
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("curricula_user_created_id_idx").on(
      table.userId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
  ],
);
