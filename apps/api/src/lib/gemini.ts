import { z } from "zod";
import type {
  CurriculumLesson,
  CurriculumLevel,
  CurriculumModule,
  CurriculumSource,
} from "@starter/shared/types";
import { env } from "../config/env";
import { HttpError } from "./http-error";

export type GeneratedCurriculum = {
  summary: string;
  modules: CurriculumModule[];
  sources: CurriculumSource[];
};

export type CurriculumGenerator = (input: {
  topic: string;
  level: CurriculumLevel;
}) => Promise<GeneratedCurriculum>;

export type LessonGenerator = (input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  objectives: string[];
}) => Promise<CurriculumLesson>;

export type TutorGenerator = (input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  moduleSummary: string;
  question: string;
}) => Promise<string>;

const aiCurriculumSchema = z.object({
  summary: z.string().trim().min(10).max(1000),
  modules: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        summary: z.string().trim().min(5).max(500),
        objectives: z.array(z.string().trim().min(2).max(200)).min(1).max(6),
      }),
    )
    .min(3)
    .max(10),
});

const aiDiagramSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("right-triangle"),
      a: z.string().trim().min(1).max(32),
      b: z.string().trim().min(1).max(32),
      c: z.string().trim().min(1).max(32),
      caption: z.string().trim().max(120).optional(),
    }),
    z.object({
      type: z.literal("circle"),
      radius: z.string().trim().min(1).max(32),
      caption: z.string().trim().max(120).optional(),
    }),
    z.object({
      type: z.literal("rectangle"),
      width: z.string().trim().min(1).max(32),
      height: z.string().trim().min(1).max(32),
      caption: z.string().trim().max(120).optional(),
    }),
    z.object({
      type: z.literal("graph"),
      a: z.coerce.number().min(-20).max(20),
      b: z.coerce.number().min(-20).max(20),
      c: z.coerce.number().min(-20).max(20),
      fn: z.enum(["poly", "sin", "cos"]).optional(),
      label: z.string().trim().max(60).optional(),
      caption: z.string().trim().max(120).optional(),
    }),
    z.object({
      type: z.literal("fraction"),
      numerator: z.coerce.number().int().min(0).max(16),
      denominator: z.coerce.number().int().min(1).max(16),
      caption: z.string().trim().max(120).optional(),
    }),
  ])
  .optional();

const aiLessonSchema = z.object({
  explanation: z.string().trim().min(20).max(4000),
  keyPoints: z.array(z.string().trim().min(3).max(240)).min(2).max(6),
  example: z.string().trim().min(10).max(1500),
  imageQuery: z.string().trim().max(120).optional(),
  diagram: aiDiagramSchema.catch(undefined),
  quiz: z
    .array(
      z
        .object({
          question: z.string().trim().min(5).max(300),
          options: z.array(z.string().trim().min(1).max(160)).min(2).max(5),
          answerIndex: z.number().int().min(0),
          explanation: z.string().trim().min(5).max(400),
        })
        .refine((q) => q.answerIndex < q.options.length, "Invalid answerIndex"),
    )
    .min(2)
    .max(5),
});

type GeminiCandidate = {
  content?: { parts?: { text?: string }[] };
  groundingMetadata?: {
    groundingChunks?: { web?: { uri?: string; title?: string } }[];
  };
};

type GeminiResponse = {
  candidates?: GeminiCandidate[];
};

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in model response.");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function extractSources(candidate?: GeminiCandidate): CurriculumSource[] {
  const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: CurriculumSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri?.trim();
    if (!uri || seen.has(uri)) continue;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    } catch {
      continue;
    }
    seen.add(uri);
    sources.push({
      title: chunk.web?.title?.trim() || new URL(uri).hostname,
      url: uri,
    });
    if (sources.length >= 6) break;
  }
  return sources;
}

const LEVEL_LABELS: Record<CurriculumLevel, string> = {
  pemula: "Pemula (dasar dari nol)",
  menengah: "Menengah (sudah paham dasar)",
  lanjutan: "Lanjutan (mendalam & praktik nyata)",
};

async function requestGemini(prompt: string, useSearch: boolean): Promise<{
  rawText: string;
  candidate: GeminiCandidate | undefined;
}> {
  if (!env.GEMINI_API_KEY) {
    throw new HttpError(
      503,
      "AI_NOT_CONFIGURED",
      "GEMINI_API_KEY belum diatur di .env.local. Minta developer menambahkan key Gemini terlebih dahulu.",
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        ...(useSearch ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new HttpError(
      502,
      "AI_UPSTREAM_ERROR",
      "Gagal menghubungi layanan Gemini. Periksa koneksi internet dan coba lagi.",
    );
  }

  // Free-tier keys may not include Google Search grounding quota; retry cleanly without search tool.
  if (useSearch && response.status === 429) {
    return requestGemini(prompt, false);
  }

  if (response.status === 401 || response.status === 403) {
    throw new HttpError(
      502,
      "AI_INVALID_KEY",
      "GEMINI_API_KEY tidak valid atau tidak memiliki izin akses.",
    );
  }
  if (response.status === 429) {
    throw new HttpError(
      429,
      "AI_RATE_LIMITED",
      "Kuota Gemini API sedang penuh. Coba lagi beberapa saat lagi.",
    );
  }
  if (!response.ok) {
    throw new HttpError(
      502,
      "AI_UPSTREAM_ERROR",
      "Layanan Gemini mengembalikan kesalahan. Coba lagi nanti.",
    );
  }

  const data = (await response.json()) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();

  if (!rawText) {
    throw new HttpError(
      502,
      "AI_INVALID_RESPONSE",
      "Gemini tidak mengembalikan jawaban. Silakan coba lagi.",
    );
  }

  return { rawText, candidate };
}

async function callGeminiCurriculum(input: {
  topic: string;
  level: CurriculumLevel;
}): Promise<GeneratedCurriculum> {
  const prompt = [
    `Cari kurikulum resmi atau standar belajar terbaru dan akurat untuk topik: "${input.topic}".`,
    `Tingkat belajar: ${LEVEL_LABELS[input.level]}.`,
    "Gunakan hasil pencarian web agar urutan materi sesuai standar kurikulum terbaru (misalnya Kurikulum Merdeka, silabus resmi, atau dokumentasi terbaru).",
    "Jawab HANYA dalam format JSON valid tanpa teks tambahan, dengan struktur persis:",
    '{"summary":"ringkasan singkat 2-3 kalimat dalam Bahasa Indonesia","modules":[{"title":"Judul Modul","summary":"Penjelasan singkat 1-2 kalimat","objectives":["Poin kompetensi 1","Poin kompetensi 2","Poin kompetensi 3"]}]}',
    "Buat 5 sampai 7 modul yang runtut dari awal sampai akhir.",
  ].join("\n");

  const { rawText, candidate } = await requestGemini(prompt, true);

  let parsedOutput: z.infer<typeof aiCurriculumSchema>;
  try {
    parsedOutput = aiCurriculumSchema.parse(extractJson(rawText));
  } catch {
    throw new HttpError(
      502,
      "AI_INVALID_RESPONSE",
      "Format kurikulum dari Gemini tidak valid. Silakan coba lagi.",
    );
  }

  return {
    summary: parsedOutput.summary,
    modules: parsedOutput.modules.map((mod, idx) => ({
      id: `mod-${idx + 1}`,
      title: mod.title,
      summary: mod.summary,
      objectives: mod.objectives,
      completed: false,
    })),
    sources: extractSources(candidate),
  };
}

type WikiQueryResponse = {
  query?: {
    pages?: Record<
      string,
      { title?: string; thumbnail?: { source?: string } }
    >;
  };
};

// Fetches an educational diagram/photo from allow-listed Wikipedia APIs (never forwards cookies).
async function findEducationalImage(
  query: string,
): Promise<{ url: string; caption: string } | undefined> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return undefined;

  for (const host of ["en.wikipedia.org", "id.wikipedia.org"]) {
    try {
      const url = new URL(`https://${host}/w/api.php`);
      url.searchParams.set("action", "query");
      url.searchParams.set("generator", "search");
      url.searchParams.set("gsrsearch", cleaned);
      url.searchParams.set("gsrlimit", "4");
      url.searchParams.set("prop", "pageimages");
      url.searchParams.set("piprop", "thumbnail");
      url.searchParams.set("pithumbsize", "800");
      url.searchParams.set("format", "json");

      const res = await fetch(url.toString(), {
        headers: { "User-Agent": "NalarinApp/1.0 (Educational Study App)" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as WikiQueryResponse;
      const pages = Object.values(data.query?.pages ?? {});
      for (const page of pages) {
        const src = page.thumbnail?.source;
        if (!src) continue;
        try {
          const parsed = new URL(src);
          if (
            parsed.protocol === "https:" &&
            parsed.hostname === "upload.wikimedia.org"
          ) {
            return {
              url: src,
              caption: page.title || cleaned,
            };
          }
        } catch {
          continue;
        }
      }
    } catch {
      // Non-fatal: lesson still works cleanly without an image.
    }
  }
  return undefined;
}

async function callGeminiLesson(input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  objectives: string[];
}): Promise<CurriculumLesson> {
  const prompt = [
    `Anda adalah tutor belajar seperti pelajarin.ai yang menjelaskan materi secara ringkas, jelas, dan fokus pada pemahaman konsep (Bahasa Indonesia).`,
    `Topik kurikulum: "${input.topic}" (${LEVEL_LABELS[input.level]}).`,
    `Modul: "${input.moduleTitle}".`,
    `Kompetensi: ${input.objectives.join("; ")}.`,
    "Jika materi berkaitan dengan matematika, fisika, atau kimia, tuliskan setiap rumus di dalam tanda $...$ memakai LaTeX standar (misal $\\frac{a}{b}$, $\\sqrt{x^2 + y^2}$, $L = \\pi r^2$, $x_1, x_2$, $\\leq$, $\\geq$, $\\neq$, $\\pm$, $\\times$, $\\theta$) agar dirender sebagai rumus buku teks asli.",
    'Visualisasi Hybrid: untuk materi Matematika/Geometri/Grafik, sertakan field "diagram" yang paling cocok (pilih salah satu: {"type":"right-triangle","a":"6 cm","b":"8 cm","c":"10 cm","caption":"..."} | {"type":"circle","radius":"7 cm","caption":"..."} | {"type":"rectangle","width":"10 cm","height":"5 cm","caption":"..."} | {"type":"graph","a":1,"b":-2,"c":-3,"fn":"poly","label":"y = x^2 - 2x - 3","caption":"..."} | {"type":"fraction","numerator":3,"denominator":4,"caption":"..."}). Untuk topik non-matematika (Biologi/Sejarah/Geografi/Astronomi/dll), kosongkan "diagram" dan isi "imageQuery" (2-4 kata bahasa Inggris untuk cari foto Wikipedia).',
    "Jawab HANYA dalam format JSON valid tanpa teks tambahan, dengan struktur persis:",
    '{"explanation":"penjelasan konsep 2-3 paragraf singkat yang mudah dipahami","keyPoints":["Poin penting 1","Poin penting 2","Poin penting 3"],"example":"1 contoh nyata atau langkah pengerjaan sederhana","imageQuery":"short visual keyword in English","quiz":[{"question":"Pertanyaan latihan","options":["Pilihan A","Pilihan B","Pilihan C","Pilihan D"],"answerIndex":0,"explanation":"Pembahasan singkat kenapa jawaban itu benar"}]}',
    "Buat 3 soal kuis pilihan ganda dengan 4 pilihan masing-masing.",
  ].join("\n");

  const { rawText } = await requestGemini(prompt, true);

  let parsed: z.infer<typeof aiLessonSchema>;
  try {
    parsed = aiLessonSchema.parse(extractJson(rawText));
  } catch {
    throw new HttpError(
      502,
      "AI_INVALID_RESPONSE",
      "Format materi & kuis dari Gemini tidak valid. Silakan coba lagi.",
    );
  }

  const image = parsed.diagram
    ? undefined
    : await findEducationalImage(
        parsed.imageQuery || `${input.topic} ${input.moduleTitle}`,
      );

  return {
    explanation: parsed.explanation,
    keyPoints: parsed.keyPoints,
    example: parsed.example,
    quiz: parsed.quiz,
    ...(parsed.diagram ? { diagram: parsed.diagram } : {}),
    ...(image ? { image } : {}),
  };
}

async function callGeminiTutor(input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  moduleSummary: string;
  question: string;
}): Promise<string> {
  const prompt = [
    "Anda adalah AI Tutor ramah seperti pelajarin.ai. Jawab dalam Bahasa Indonesia yang sederhana, runtut langkah demi langkah, dan bantu siswa memahami konsepnya (maksimal 2-3 paragraf singkat).",
    "Untuk soal matematika/sains, gunakan simbol matematika yang rapi (×, ÷, ±, √, ², ³, π, θ, ≤, ≥, ≠, °, ∑, ∫, →) atau notasi LaTeX singkat ($...$).",
    `Topik: "${input.topic}" (${LEVEL_LABELS[input.level]}).`,
    `Modul: "${input.moduleTitle}" — ${input.moduleSummary}.`,
    `Pertanyaan siswa: "${input.question}"`,
  ].join("\n");

  const { rawText } = await requestGemini(prompt, false);
  return rawText;
}

let activeCurriculumGenerator: CurriculumGenerator = callGeminiCurriculum;
let activeLessonGenerator: LessonGenerator = callGeminiLesson;
let activeTutorGenerator: TutorGenerator = callGeminiTutor;

export function generateCurriculumWithAi(input: {
  topic: string;
  level: CurriculumLevel;
}): Promise<GeneratedCurriculum> {
  return activeCurriculumGenerator(input);
}

export function generateLessonWithAi(input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  objectives: string[];
}): Promise<CurriculumLesson> {
  return activeLessonGenerator(input);
}

export function askTutorWithAi(input: {
  topic: string;
  level: CurriculumLevel;
  moduleTitle: string;
  moduleSummary: string;
  question: string;
}): Promise<string> {
  return activeTutorGenerator(input);
}

export function setCurriculumGeneratorForTest(
  generator: CurriculumGenerator | null,
) {
  activeCurriculumGenerator = generator ?? callGeminiCurriculum;
}

export function setLessonGeneratorForTest(generator: LessonGenerator | null) {
  activeLessonGenerator = generator ?? callGeminiLesson;
}

export function setTutorGeneratorForTest(generator: TutorGenerator | null) {
  activeTutorGenerator = generator ?? callGeminiTutor;
}
