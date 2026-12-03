// The JSON contract between the API and the mobile app. Timestamps cross the wire
// as ISO strings, so these are the shapes the app actually receives.

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: { field: string; message: string }[];
  };
};

export type PageMeta = { limit: number; offset: number; hasMore: boolean };

export type Paginated<T> = { data: T[]; meta: PageMeta };

export type DataResponse<T> = { data: T };

export type NoteDto = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminNoteDto = NoteDto & { ownerName: string; ownerEmail: string };

export type CurriculumLevel = "pemula" | "menengah" | "lanjutan";

export type CurriculumQuizItem = {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
};

export type CurriculumLessonImage = {
  url: string;
  caption: string;
};

export type CurriculumDiagram =
  | {
      type: "right-triangle";
      a: string;
      b: string;
      c: string;
      caption?: string;
    }
  | {
      type: "circle";
      radius: string;
      caption?: string;
    }
  | {
      type: "rectangle";
      width: string;
      height: string;
      caption?: string;
    }
  | {
      type: "graph";
      a: number;
      b: number;
      c: number;
      fn?: "poly" | "sin" | "cos";
      label?: string;
      caption?: string;
    }
  | {
      type: "fraction";
      numerator: number;
      denominator: number;
      caption?: string;
    };

export type CurriculumLesson = {
  explanation: string;
  keyPoints: string[];
  example: string;
  quiz: CurriculumQuizItem[];
  image?: CurriculumLessonImage;
  diagram?: CurriculumDiagram;
};

export type CurriculumModule = {
  id: string;
  title: string;
  summary: string;
  objectives: string[];
  completed: boolean;
  lesson?: CurriculumLesson;
};

export type CurriculumSource = {
  title: string;
  url: string;
};

export type CurriculumDto = {
  id: string;
  topic: string;
  level: CurriculumLevel;
  summary: string;
  modules: CurriculumModule[];
  sources: CurriculumSource[];
  createdAt: string;
  updatedAt: string;
};
