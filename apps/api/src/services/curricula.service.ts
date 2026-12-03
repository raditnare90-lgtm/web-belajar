import { and, count, desc, eq, gte } from "drizzle-orm";
import type {
  AskTutorInput,
  GenerateCurriculumInput,
  ListCurriculaInput,
  ToggleCurriculumModuleInput,
} from "@starter/shared/validators/curricula";
import { db } from "../db";
import { curricula } from "../db/schema";
import {
  askTutorWithAi,
  generateCurriculumWithAi,
  generateLessonWithAi,
} from "../lib/gemini";
import { HttpError } from "../lib/http-error";

const MAX_GENERATIONS_PER_HOUR = 20;
const MAX_TUTOR_QUESTIONS_PER_HOUR = 30;
// shortcut: in-memory per-user tutor rate limit resets on restart, move to PostgreSQL if scaled to multiple instances.
const tutorCalls = new Map<string, number[]>();

function checkTutorQuota(userId: string) {
  const cutoff = Date.now() - 60 * 60 * 1000;
  const recent = (tutorCalls.get(userId) ?? []).filter((ts) => ts >= cutoff);
  if (recent.length >= MAX_TUTOR_QUESTIONS_PER_HOUR) {
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "Batas pertanyaan Tutor AI (30 per jam) tercapai. Coba lagi nanti.",
    );
  }
  recent.push(Date.now());
  tutorCalls.set(userId, recent);
}

const fields = {
  id: curricula.id,
  topic: curricula.topic,
  level: curricula.level,
  summary: curricula.summary,
  modules: curricula.modules,
  sources: curricula.sources,
  createdAt: curricula.createdAt,
  updatedAt: curricula.updatedAt,
};

export async function listCurricula(
  userId: string,
  { limit, offset }: ListCurriculaInput,
) {
  const rows = await db
    .select(fields)
    .from(curricula)
    .where(eq(curricula.userId, userId))
    .orderBy(desc(curricula.createdAt), desc(curricula.id))
    .limit(limit + 1)
    .offset(offset);
  return {
    data: rows.slice(0, limit),
    meta: { limit, offset, hasMore: rows.length > limit },
  };
}

export async function getCurriculum(userId: string, id: string) {
  const [item] = await db
    .select(fields)
    .from(curricula)
    .where(and(eq(curricula.id, id), eq(curricula.userId, userId)))
    .limit(1);
  return item;
}

export async function generateCurriculum(
  userId: string,
  input: GenerateCurriculumInput,
) {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [{ total }] = await db
    .select({ total: count() })
    .from(curricula)
    .where(
      and(eq(curricula.userId, userId), gte(curricula.createdAt, oneHourAgo)),
    );

  if (total >= MAX_GENERATIONS_PER_HOUR) {
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "Batas pencarian kurikulum (20 per jam) tercapai. Coba lagi nanti.",
    );
  }

  const generated = await generateCurriculumWithAi(input);

  const [created] = await db
    .insert(curricula)
    .values({
      userId,
      topic: input.topic,
      level: input.level,
      summary: generated.summary,
      modules: generated.modules,
      sources: generated.sources,
    })
    .returning(fields);

  return created;
}

export async function toggleCurriculumModule(
  userId: string,
  id: string,
  input: ToggleCurriculumModuleInput,
) {
  const existing = await getCurriculum(userId, id);
  if (!existing) return undefined;

  const found = existing.modules.some((m) => m.id === input.moduleId);
  if (!found) {
    throw new HttpError(404, "NOT_FOUND", "Modul tidak ditemukan.");
  }

  const nextModules = existing.modules.map((m) =>
    m.id === input.moduleId ? { ...m, completed: input.completed } : m,
  );

  const [updated] = await db
    .update(curricula)
    .set({ modules: nextModules })
    .where(and(eq(curricula.id, id), eq(curricula.userId, userId)))
    .returning(fields);

  return updated;
}

export async function ensureModuleLesson(
  userId: string,
  id: string,
  moduleId: string,
) {
  const existing = await getCurriculum(userId, id);
  if (!existing) return undefined;

  const target = existing.modules.find((m) => m.id === moduleId);
  if (!target) {
    throw new HttpError(404, "NOT_FOUND", "Modul tidak ditemukan.");
  }
  if (target.lesson) return existing;

  const lesson = await generateLessonWithAi({
    topic: existing.topic,
    level: existing.level,
    moduleTitle: target.title,
    objectives: target.objectives,
  });

  const nextModules = existing.modules.map((m) =>
    m.id === moduleId ? { ...m, lesson } : m,
  );

  const [updated] = await db
    .update(curricula)
    .set({ modules: nextModules })
    .where(and(eq(curricula.id, id), eq(curricula.userId, userId)))
    .returning(fields);

  return updated;
}

export async function askCurriculumTutor(
  userId: string,
  id: string,
  input: AskTutorInput,
) {
  const existing = await getCurriculum(userId, id);
  if (!existing) return undefined;

  const target = existing.modules.find((m) => m.id === input.moduleId);
  if (!target) {
    throw new HttpError(404, "NOT_FOUND", "Modul tidak ditemukan.");
  }

  checkTutorQuota(userId);

  const answer = await askTutorWithAi({
    topic: existing.topic,
    level: existing.level,
    moduleTitle: target.title,
    moduleSummary: target.summary,
    question: input.question,
  });

  return { answer };
}

export async function deleteCurriculum(userId: string, id: string) {
  const [deleted] = await db
    .delete(curricula)
    .where(and(eq(curricula.id, id), eq(curricula.userId, userId)))
    .returning({ id: curricula.id });
  return Boolean(deleted);
}
