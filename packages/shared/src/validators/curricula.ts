import { z } from "zod";

export const curriculumLevelSchema = z.enum(["pemula", "menengah", "lanjutan"]);

export const generateCurriculumSchema = z
  .object({
    topic: z.string().trim().min(2).max(160),
    level: curriculumLevelSchema.default("pemula"),
  })
  .strict();

export const toggleCurriculumModuleSchema = z
  .object({
    moduleId: z.string().trim().min(1).max(64),
    completed: z.boolean(),
  })
  .strict();

export const generateLessonSchema = z
  .object({
    moduleId: z.string().trim().min(1).max(64),
  })
  .strict();

export const askTutorSchema = z
  .object({
    moduleId: z.string().trim().min(1).max(64),
    question: z.string().trim().min(2).max(500),
  })
  .strict();

export const curriculumIdSchema = z.string().uuid();

export const listCurriculaSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  })
  .strict();

export type GenerateCurriculumInput = z.infer<typeof generateCurriculumSchema>;
export type ToggleCurriculumModuleInput = z.infer<
  typeof toggleCurriculumModuleSchema
>;
export type GenerateLessonInput = z.infer<typeof generateLessonSchema>;
export type AskTutorInput = z.infer<typeof askTutorSchema>;
export type ListCurriculaInput = z.infer<typeof listCurriculaSchema>;
