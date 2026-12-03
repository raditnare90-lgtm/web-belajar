import { Router } from "express";
import {
  askTutorSchema,
  curriculumIdSchema,
  generateCurriculumSchema,
  generateLessonSchema,
  listCurriculaSchema,
  toggleCurriculumModuleSchema,
} from "@starter/shared/validators/curricula";
import { HttpError } from "../lib/http-error";
import { getAuth, requireAuth } from "../middleware/auth";
import { jsonBody } from "../middleware/body";
import { requireTrustedOrigin } from "../middleware/origin";
import {
  askCurriculumTutor,
  deleteCurriculum,
  ensureModuleLesson,
  generateCurriculum,
  getCurriculum,
  listCurricula,
  toggleCurriculumModule,
} from "../services/curricula.service";

export const curriculaRouter = Router();

curriculaRouter.use(requireAuth, requireTrustedOrigin);

curriculaRouter.get("/", async (req, res) => {
  const query = listCurriculaSchema.parse(req.query);
  res.json(await listCurricula(getAuth(req).user.id, query));
});

curriculaRouter.post("/generate", jsonBody, async (req, res) => {
  const input = generateCurriculumSchema.parse(req.body);
  const curriculum = await generateCurriculum(getAuth(req).user.id, input);
  res
    .status(201)
    .location(`/api/curricula/${curriculum.id}`)
    .json({ data: curriculum });
});

curriculaRouter.get("/:id", async (req, res) => {
  const id = curriculumIdSchema.parse(req.params.id);
  const curriculum = await getCurriculum(getAuth(req).user.id, id);
  if (!curriculum) {
    throw new HttpError(404, "NOT_FOUND", "Kurikulum tidak ditemukan.");
  }
  res.json({ data: curriculum });
});

curriculaRouter.patch("/:id/modules", jsonBody, async (req, res) => {
  const id = curriculumIdSchema.parse(req.params.id);
  const input = toggleCurriculumModuleSchema.parse(req.body);
  const curriculum = await toggleCurriculumModule(
    getAuth(req).user.id,
    id,
    input,
  );
  if (!curriculum) {
    throw new HttpError(404, "NOT_FOUND", "Kurikulum tidak ditemukan.");
  }
  res.json({ data: curriculum });
});

curriculaRouter.post("/:id/lesson", jsonBody, async (req, res) => {
  const id = curriculumIdSchema.parse(req.params.id);
  const { moduleId } = generateLessonSchema.parse(req.body);
  const curriculum = await ensureModuleLesson(
    getAuth(req).user.id,
    id,
    moduleId,
  );
  if (!curriculum) {
    throw new HttpError(404, "NOT_FOUND", "Kurikulum tidak ditemukan.");
  }
  res.json({ data: curriculum });
});

curriculaRouter.post("/:id/ask", jsonBody, async (req, res) => {
  const id = curriculumIdSchema.parse(req.params.id);
  const input = askTutorSchema.parse(req.body);
  const reply = await askCurriculumTutor(getAuth(req).user.id, id, input);
  if (!reply) {
    throw new HttpError(404, "NOT_FOUND", "Kurikulum tidak ditemukan.");
  }
  res.json({ data: reply });
});

curriculaRouter.delete("/:id", async (req, res) => {
  const id = curriculumIdSchema.parse(req.params.id);
  if (!(await deleteCurriculum(getAuth(req).user.id, id))) {
    throw new HttpError(404, "NOT_FOUND", "Kurikulum tidak ditemukan.");
  }
  res.status(204).end();
});
