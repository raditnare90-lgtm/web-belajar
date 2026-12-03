import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  BookOpen,
  CheckCircle2,
  HelpCircle,
  MessageCircle,
  Send,
} from "lucide-react-native";
import { ListState } from "@/components/list-state";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import {
  useAskCurriculumTutor,
  useCurriculum,
  useEnsureModuleLesson,
  useToggleCurriculumModule,
} from "@/features/curricula/hooks";
import { errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type TabKey = "materi" | "kuis" | "tutor";

type TutorMessage = { role: "user" | "tutor"; text: string };

const MATH_SYMBOLS = [
  "²",
  "³",
  "√",
  "π",
  "×",
  "÷",
  "±",
  "≤",
  "≥",
  "≠",
  "≈",
  "°",
  "θ",
  "α",
  "β",
  "∑",
  "∫",
  "∞",
  "→",
];

export default function LessonScreen() {
  const params = useLocalSearchParams<{
    curriculumId: string;
    moduleId: string;
  }>();
  const curriculumId =
    typeof params.curriculumId === "string" ? params.curriculumId : "";
  const moduleId = typeof params.moduleId === "string" ? params.moduleId : "";

  const query = useCurriculum(curriculumId);
  const ensureLesson = useEnsureModuleLesson(curriculumId);
  const toggleModule = useToggleCurriculumModule(curriculumId);
  const askTutor = useAskCurriculumTutor(curriculumId);

  const [tab, setTab] = useState<TabKey>("materi");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const requestedRef = useRef(false);

  const item = query.data;
  const mod = item?.modules.find((m) => m.id === moduleId);

  useEffect(() => {
    if (mod && !mod.lesson && !requestedRef.current) {
      requestedRef.current = true;
      ensureLesson.mutate({ moduleId: mod.id });
    }
  }, [mod, ensureLesson]);

  if (query.isPending || query.error || !item || !mod) {
    return (
      <View className="flex-1 bg-background p-6">
        <Stack.Screen options={{ title: "Belajar" }} />
        <ListState
          loading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
          empty="Modul tidak ditemukan."
        />
      </View>
    );
  }

  async function onSendQuestion() {
    const trimmed = question.trim();
    if (askTutor.isPending || trimmed.length < 2 || !mod) return;
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuestion("");
    try {
      const { answer } = await askTutor.mutateAsync({
        moduleId: mod.id,
        question: trimmed,
      });
      setMessages((prev) => [...prev, { role: "tutor", text: answer }]);
    } catch {
      // Error renders below.
    }
  }

  const lesson = mod.lesson;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-6"
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: mod.title }} />

      <View className="gap-1">
        <Text className="text-xs font-medium uppercase tracking-wide text-primary">
          {item.topic} · {item.level}
        </Text>
        <Text className="text-2xl font-semibold tracking-tight">
          {mod.title}
        </Text>
        <Text className="text-sm leading-5 text-muted-foreground">
          {mod.summary}
        </Text>
      </View>

      <View className="flex-row gap-2">
        {(
          [
            { key: "materi", label: "Materi", icon: BookOpen },
            { key: "kuis", label: "Kuis", icon: HelpCircle },
            { key: "tutor", label: "Tutor AI", icon: MessageCircle },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              testID={`tab-${t.key}`}
              onPress={() => setTab(t.key)}
              className={cn(
                "flex-1 flex-row items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5",
                active
                  ? "border-primary bg-primary"
                  : "border-border bg-card",
              )}
            >
              <Icon
                as={t.icon}
                size={15}
                className={
                  active ? "text-primary-foreground" : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-sm font-medium",
                  active ? "text-primary-foreground" : "text-foreground",
                )}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab !== "tutor" && !lesson ? (
        <View className="items-center gap-3 rounded-2xl border border-border bg-card p-6">
          {ensureLesson.isPending ? (
            <>
              <ActivityIndicator />
              <Text className="text-sm text-muted-foreground">
                Menyiapkan materi ringkas & kuis…
              </Text>
            </>
          ) : ensureLesson.error ? (
            <>
              <Text
                role="alert"
                className="text-center text-sm leading-5 text-destructive"
              >
                {errorMessage(ensureLesson.error)}
              </Text>
              <Button
                variant="outline"
                onPress={() => ensureLesson.mutate({ moduleId: mod.id })}
              >
                <Text>Coba lagi</Text>
              </Button>
            </>
          ) : null}
        </View>
      ) : null}

      {tab === "materi" && lesson ? (
        <View className="gap-4">
          <View className="gap-2 rounded-2xl border border-border bg-card p-5">
            <Text className="text-base font-semibold">Penjelasan Konsep</Text>
            <Text className="text-sm leading-6 text-foreground">
              {lesson.explanation}
            </Text>
          </View>

          <View className="gap-2 rounded-2xl border border-border bg-card p-5">
            <Text className="text-base font-semibold">Poin Penting</Text>
            {lesson.keyPoints.map((pt, i) => (
              <Text
                key={`kp-${i}`}
                className="text-sm leading-6 text-muted-foreground"
              >
                • {pt}
              </Text>
            ))}
          </View>

          <View className="gap-2 rounded-2xl border border-primary/20 bg-primary/5 p-5">
            <Text className="text-base font-semibold text-primary">
              Contoh Singkat
            </Text>
            <Text className="text-sm leading-6 text-foreground">
              {lesson.example}
            </Text>
          </View>
        </View>
      ) : null}

      {tab === "kuis" && lesson ? (
        <View className="gap-4">
          {lesson.quiz.map((q, qIdx) => {
            const chosen = answers[qIdx];
            const answered = chosen !== undefined;
            return (
              <View
                key={`q-${qIdx}`}
                className="gap-3 rounded-2xl border border-border bg-card p-5"
              >
                <Text className="text-sm font-semibold leading-5">
                  {qIdx + 1}. {q.question}
                </Text>
                <View className="gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isChosen = chosen === optIdx;
                    const isCorrect = optIdx === q.answerIndex;
                    return (
                      <Pressable
                        key={`q-${qIdx}-o-${optIdx}`}
                        onPress={() =>
                          setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                        }
                        className={cn(
                          "rounded-lg border px-3.5 py-2.5",
                          !answered && "border-border bg-background",
                          answered &&
                            isCorrect &&
                            "border-primary bg-primary/10",
                          answered &&
                            isChosen &&
                            !isCorrect &&
                            "border-destructive bg-destructive/10",
                          answered &&
                            !isChosen &&
                            !isCorrect &&
                            "border-border bg-background opacity-60",
                        )}
                      >
                        <Text className="text-sm text-foreground">{opt}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {answered ? (
                  <Text
                    className={cn(
                      "text-xs leading-5",
                      chosen === q.answerIndex
                        ? "text-primary"
                        : "text-destructive",
                    )}
                  >
                    {chosen === q.answerIndex ? "Benar! " : "Kurang tepat. "}
                    {q.explanation}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {tab === "tutor" ? (
        <View className="gap-4">
          <View className="gap-3 rounded-2xl border border-border bg-card p-5">
            <Text className="text-base font-semibold">Tanya Tutor AI</Text>
            <Text className="text-sm leading-5 text-muted-foreground">
              Tanyakan bagian mana saja dari modul ini yang masih membingungkan.
            </Text>

            {messages.length > 0 ? (
              <View className="gap-2.5">
                {messages.map((msg, i) => (
                  <View
                    key={`msg-${i}`}
                    className={cn(
                      "rounded-xl px-4 py-3",
                      msg.role === "user"
                        ? "self-end bg-primary"
                        : "self-start border border-border bg-background",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-sm leading-5",
                        msg.role === "user"
                          ? "text-primary-foreground"
                          : "text-foreground",
                      )}
                    >
                      {msg.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {askTutor.error ? (
              <Text
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive"
              >
                {errorMessage(askTutor.error)}
              </Text>
            ) : null}

            <View className="gap-2">
              <Label nativeID="tutor-question-label">Pertanyaan Anda</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-1.5 py-1"
              >
                {MATH_SYMBOLS.map((sym) => (
                  <Pressable
                    key={sym}
                    onPress={() => setQuestion((prev) => prev + sym)}
                    className="min-w-8 items-center justify-center rounded-md border border-border bg-background px-2 py-1 active:opacity-70"
                  >
                    <Text className="text-sm font-semibold">{sym}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View className="flex-row gap-2">
                <Input
                  aria-labelledby="tutor-question-label"
                  testID="tutor-question-input"
                  className="flex-1"
                  value={question}
                  onChangeText={setQuestion}
                  maxLength={500}
                  placeholder="Contoh: Jelaskan dengan analogi sehari-hari"
                  returnKeyType="send"
                  onSubmitEditing={() => void onSendQuestion()}
                />
                <Button
                  size="icon"
                  aria-label="Kirim pertanyaan"
                  disabled={askTutor.isPending || question.trim().length < 2}
                  onPress={() => void onSendQuestion()}
                >
                  {askTutor.isPending ? (
                    <ActivityIndicator className="text-primary-foreground" />
                  ) : (
                    <Icon
                      as={Send}
                      size={16}
                      className="text-primary-foreground"
                    />
                  )}
                </Button>
              </View>
            </View>
          </View>
        </View>
      ) : null}

      <Button
        variant={mod.completed ? "outline" : "default"}
        onPress={() =>
          toggleModule.mutate({ moduleId: mod.id, completed: !mod.completed })
        }
      >
        <Icon
          as={CheckCircle2}
          size={16}
          className={
            mod.completed ? "text-primary" : "text-primary-foreground"
          }
        />
        <Text>
          {mod.completed ? "Modul Sudah Selesai" : "Tandai Modul Selesai"}
        </Text>
      </Button>
    </ScrollView>
  );
}
