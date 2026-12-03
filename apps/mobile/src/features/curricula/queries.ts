import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getCurriculum, listCurricula } from "./api";

export const CURRICULA_PAGE_SIZE = 20;

export const curriculaKeys = {
  all: ["curricula"] as const,
  lists: () => [...curriculaKeys.all, "list"] as const,
  details: () => [...curriculaKeys.all, "detail"] as const,
  detail: (id: string) => [...curriculaKeys.details(), id] as const,
};

export function curriculaListQuery() {
  return infiniteQueryOptions({
    queryKey: curriculaKeys.lists(),
    queryFn: ({ pageParam, signal }) =>
      listCurricula({ limit: CURRICULA_PAGE_SIZE, offset: pageParam }, signal),
    initialPageParam: 0,
    getNextPageParam: ({ meta }) =>
      meta.hasMore ? meta.offset + meta.limit : undefined,
  });
}

export function curriculumQuery(id: string) {
  return queryOptions({
    queryKey: curriculaKeys.detail(id),
    queryFn: ({ signal }) => getCurriculum(id, signal),
    enabled: Boolean(id),
  });
}
