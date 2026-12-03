import type {
  CurriculumDto,
  DataResponse,
  Paginated,
} from "@starter/shared/types";
import type {
  AskTutorInput,
  GenerateCurriculumInput,
  GenerateLessonInput,
  ListCurriculaInput,
  ToggleCurriculumModuleInput,
} from "@starter/shared/validators/curricula";
import { apiFetch } from "@/lib/api/client";

export function listCurricula(params: ListCurriculaInput, signal?: AbortSignal) {
  return apiFetch<Paginated<CurriculumDto>>("/api/curricula", {
    query: params,
    signal,
  });
}

export async function getCurriculum(id: string, signal?: AbortSignal) {
  const { data } = await apiFetch<DataResponse<CurriculumDto>>(
    `/api/curricula/${encodeURIComponent(id)}`,
    { signal },
  );
  return data;
}

export async function generateCurriculum(input: GenerateCurriculumInput) {
  const { data } = await apiFetch<DataResponse<CurriculumDto>>(
    "/api/curricula/generate",
    {
      method: "POST",
      body: input,
    },
  );
  return data;
}

export async function toggleCurriculumModule(
  id: string,
  input: ToggleCurriculumModuleInput,
) {
  const { data } = await apiFetch<DataResponse<CurriculumDto>>(
    `/api/curricula/${encodeURIComponent(id)}/modules`,
    {
      method: "PATCH",
      body: input,
    },
  );
  return data;
}

export async function ensureModuleLesson(
  id: string,
  input: GenerateLessonInput,
) {
  const { data } = await apiFetch<DataResponse<CurriculumDto>>(
    `/api/curricula/${encodeURIComponent(id)}/lesson`,
    { method: "POST", body: input },
  );
  return data;
}

export async function askCurriculumTutor(id: string, input: AskTutorInput) {
  const { data } = await apiFetch<DataResponse<{ answer: string }>>(
    `/api/curricula/${encodeURIComponent(id)}/ask`,
    { method: "POST", body: input },
  );
  return data;
}

export function deleteCurriculum(id: string) {
  return apiFetch<void>(`/api/curricula/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
