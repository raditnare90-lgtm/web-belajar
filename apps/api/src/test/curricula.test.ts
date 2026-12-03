import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import {
  setCurriculumGeneratorForTest,
  setLessonGeneratorForTest,
  setTutorGeneratorForTest,
} from "../lib/gemini";
import { agent, originHeader, signUp } from "./helpers";

const app = createApp();

const stubCurriculum = async () => ({
  summary: "Kurikulum terstruktur dasar untuk memahami konsep inti secara runtut.",
  modules: [
    {
      id: "mod-1",
      title: "Pengenalan Dasar",
      summary: "Memahami pondasi awal dan istilah penting.",
      objectives: ["Memahami konsep utama", "Mengenal alat yang dipakai"],
      completed: false,
    },
    {
      id: "mod-2",
      title: "Latihan Praktik",
      summary: "Menerapkan konsep pada contoh nyata.",
      objectives: ["Menyelesaikan latihan mandiri"],
      completed: false,
    },
    {
      id: "mod-3",
      title: "Evaluasi Akhir",
      summary: "Mengukur pemahaman secara menyeluruh.",
      objectives: ["Membuat proyek mini"],
      completed: false,
    },
  ],
  sources: [
    {
      title: "Kurikulum Merdeka Resmi",
      url: "https://kurikulum.kemdikbud.go.id/",
    },
  ],
});

afterEach(() => {
  setCurriculumGeneratorForTest(null);
  setLessonGeneratorForTest(null);
  setTutorGeneratorForTest(null);
});

describe("Curricula API", () => {
  it("requires a session for every endpoint and answers JSON 401", async () => {
    const id = randomUUID();
    const client = agent(app);
    for (const [method, url] of [
      ["get", "/api/curricula"],
      ["post", "/api/curricula/generate"],
      ["get", `/api/curricula/${id}`],
      ["patch", `/api/curricula/${id}/modules`],
      ["delete", `/api/curricula/${id}`],
    ] as const) {
      const response = await client[method](url).set(originHeader);
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: "UNAUTHORIZED", message: "Sign in to continue." },
      });
    }
  });

  it("generates, persists, toggles module progress, and deletes curricula", async () => {
    setCurriculumGeneratorForTest(stubCurriculum);
    const client = agent(app);
    await signUp(client);

    const created = await client
      .post("/api/curricula/generate")
      .set(originHeader)
      .send({ topic: "  Python Dasar  ", level: "pemula" });

    expect(created.status).toBe(201);
    const item = created.body.data;
    expect(item.topic).toBe("Python Dasar");
    expect(item.level).toBe("pemula");
    expect(item.modules).toHaveLength(3);
    expect(item.sources).toHaveLength(1);
    expect(item).not.toHaveProperty("userId");
    expect(created.headers.location).toBe(`/api/curricula/${item.id}`);

    const list = await client.get("/api/curricula");
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(item.id);

    const toggled = await client
      .patch(`/api/curricula/${item.id}/modules`)
      .set(originHeader)
      .send({ moduleId: "mod-1", completed: true });
    expect(toggled.status).toBe(200);
    expect(toggled.body.data.modules[0].completed).toBe(true);
    expect(toggled.body.data.modules[1].completed).toBe(false);

    const missingMod = await client
      .patch(`/api/curricula/${item.id}/modules`)
      .set(originHeader)
      .send({ moduleId: "does-not-exist", completed: true });
    expect(missingMod.status).toBe(404);

    const deleted = await client
      .delete(`/api/curricula/${item.id}`)
      .set(originHeader);
    expect(deleted.status).toBe(204);
    expect((await client.get(`/api/curricula/${item.id}`)).status).toBe(404);
  });

  it("isolates accounts and rejects invalid inputs or untrusted origins", async () => {
    setCurriculumGeneratorForTest(stubCurriculum);
    const owner = agent(app);
    await signUp(owner);
    const item = (
      await owner
        .post("/api/curricula/generate")
        .set(originHeader)
        .send({ topic: "Fisika SMA", level: "menengah" })
    ).body.data;

    const stranger = agent(app);
    await signUp(stranger);
    expect((await stranger.get("/api/curricula")).body.data).toEqual([]);

    const readOther = await stranger.get(`/api/curricula/${item.id}`);
    const readMissing = await stranger.get(`/api/curricula/${randomUUID()}`);
    expect(readOther.status).toBe(404);
    expect(readOther.body).toEqual(readMissing.body);

    expect(
      (
        await stranger
          .patch(`/api/curricula/${item.id}/modules`)
          .set(originHeader)
          .send({ moduleId: "mod-1", completed: true })
      ).status,
    ).toBe(404);

    expect(
      (
        await stranger
          .delete(`/api/curricula/${item.id}`)
          .set(originHeader)
      ).status,
    ).toBe(404);

    for (const badBody of [
      {},
      { topic: "a" },
      { topic: "Matematika", level: "expert" },
      { topic: "Matematika", userId: "injected" },
    ]) {
      const res = await owner
        .post("/api/curricula/generate")
        .set(originHeader)
        .send(badBody);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    const badOrigin = await owner
      .post("/api/curricula/generate")
      .set({ Origin: "https://untrusted.example" })
      .send({ topic: "Matematika", level: "pemula" });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("FORBIDDEN_ORIGIN");
  });

  it("returns 503 AI_NOT_CONFIGURED when GEMINI_API_KEY is not set", async () => {
    const client = agent(app);
    await signUp(client);
    const res = await client
      .post("/api/curricula/generate")
      .set(originHeader)
      .send({ topic: "Biologi Dasar", level: "pemula" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AI_NOT_CONFIGURED");
  });

  it("generates and caches module lessons with quizzes, and answers tutor questions", async () => {
    setCurriculumGeneratorForTest(stubCurriculum);
    let lessonCalls = 0;
    setLessonGeneratorForTest(async () => {
      lessonCalls += 1;
      return {
        explanation:
          "Penjelasan singkat tentang pondasi utama modul ini dengan bahasa sederhana.",
        keyPoints: ["Poin inti pertama", "Poin inti kedua"],
        example: "Contoh sederhana penerapan konsep dalam kehidupan sehari-hari.",
        quiz: [
          {
            question: "Apa tujuan utama modul ini?",
            options: ["Memahami konsep", "Menghafal tanpa paham"],
            answerIndex: 0,
            explanation: "Fokus belajar adalah memahami konsep secara utuh.",
          },
          {
            question: "Langkah pertama belajar yang tepat?",
            options: ["Langsung ujian", "Pahami dasar dulu"],
            answerIndex: 1,
            explanation: "Dasar yang kuat memudahkan tahap berikutnya.",
          },
        ],
      };
    });
    setTutorGeneratorForTest(async ({ question }) => `Jawaban tutor untuk: ${question}`);

    const client = agent(app);
    await signUp(client);
    const created = (
      await client
        .post("/api/curricula/generate")
        .set(originHeader)
        .send({ topic: "Matematika Dasar", level: "pemula" })
    ).body.data;

    const firstLesson = await client
      .post(`/api/curricula/${created.id}/lesson`)
      .set(originHeader)
      .send({ moduleId: "mod-1" });
    expect(firstLesson.status).toBe(200);
    expect(firstLesson.body.data.modules[0].lesson.quiz).toHaveLength(2);
    expect(lessonCalls).toBe(1);

    // Second call uses the cached lesson from PostgreSQL without calling AI again.
    const cachedLesson = await client
      .post(`/api/curricula/${created.id}/lesson`)
      .set(originHeader)
      .send({ moduleId: "mod-1" });
    expect(cachedLesson.status).toBe(200);
    expect(lessonCalls).toBe(1);

    const tutorReply = await client
      .post(`/api/curricula/${created.id}/ask`)
      .set(originHeader)
      .send({ moduleId: "mod-1", question: "Beri contoh lain?" });
    expect(tutorReply.status).toBe(200);
    expect(tutorReply.body.data.answer).toBe(
      "Jawaban tutor untuk: Beri contoh lain?",
    );
  });
});
