import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from "@tanstack/react-query";
import type { CurriculumDto, Paginated } from "@starter/shared/types";
import type {
  AskTutorInput,
  GenerateLessonInput,
  ToggleCurriculumModuleInput,
} from "@starter/shared/validators/curricula";
import {
  askCurriculumTutor,
  deleteCurriculum,
  ensureModuleLesson,
  generateCurriculum,
  toggleCurriculumModule,
} from "./api";
import {
  curriculaKeys,
  curriculaListQuery,
  curriculumQuery,
} from "./queries";

type CurriculaPages = InfiniteData<Paginated<CurriculumDto>, number>;

export function useCurricula() {
  return useInfiniteQuery(curriculaListQuery());
}

export function useCurriculum(id: string) {
  return useQuery(curriculumQuery(id));
}

export function useGenerateCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: generateCurriculum,
    onSuccess: (curriculum) => {
      queryClient.setQueryData(curriculaKeys.detail(curriculum.id), curriculum);
      return queryClient.invalidateQueries({
        queryKey: curriculaKeys.lists(),
      });
    },
  });
}

export function useToggleCurriculumModule(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ToggleCurriculumModuleInput) =>
      toggleCurriculumModule(id, input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: curriculaKeys.detail(id) });
      const previous = queryClient.getQueryData<CurriculumDto>(
        curriculaKeys.detail(id),
      );
      if (previous) {
        queryClient.setQueryData<CurriculumDto>(curriculaKeys.detail(id), {
          ...previous,
          modules: previous.modules.map((mod) =>
            mod.id === input.moduleId
              ? { ...mod, completed: input.completed }
              : mod,
          ),
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(curriculaKeys.detail(id), context.previous);
      }
    },
    onSuccess: (curriculum) => {
      queryClient.setQueryData(curriculaKeys.detail(id), curriculum);
      return queryClient.invalidateQueries({
        queryKey: curriculaKeys.lists(),
      });
    },
  });
}

export function useEnsureModuleLesson(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: GenerateLessonInput) => ensureModuleLesson(id, input),
    onSuccess: (curriculum) => {
      queryClient.setQueryData(curriculaKeys.detail(id), curriculum);
    },
  });
}

export function useAskCurriculumTutor(id: string) {
  return useMutation({
    mutationFn: (input: AskTutorInput) => askCurriculumTutor(id, input),
  });
}

export function useDeleteCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteCurriculum,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: curriculaKeys.lists() });
      const previous = queryClient.getQueriesData<CurriculaPages>({
        queryKey: curriculaKeys.lists(),
      });
      queryClient.setQueriesData<CurriculaPages>(
        { queryKey: curriculaKeys.lists() },
        (list) =>
          list && {
            ...list,
            pages: list.pages.map((page) => ({
              ...page,
              data: page.data.filter((item) => item.id !== id),
            })),
          },
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      for (const [key, data] of context?.previous ?? [])
        queryClient.setQueryData(key as QueryKey, data);
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: curriculaKeys.detail(id) });
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: curriculaKeys.lists() }),
  });
}
