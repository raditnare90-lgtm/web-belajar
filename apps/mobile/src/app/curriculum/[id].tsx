import { Linking, Pressable, ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  ExternalLink,
} from "lucide-react-native";
import { ListState } from "@/components/list-state";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  useCurriculum,
  useToggleCurriculumModule,
} from "@/features/curricula/hooks";
import { cn } from "@/lib/utils";

export default function CurriculumDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const curriculumId = typeof id === "string" ? id : "";
  const query = useCurriculum(curriculumId);
  const toggle = useToggleCurriculumModule(curriculumId);

  if (query.isPending || query.error || !query.data) {
    return (
      <View className="flex-1 bg-background p-6">
        <Stack.Screen options={{ title: "Kurikulum" }} />
        <ListState
          loading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
          empty="Kurikulum tidak ditemukan."
        />
      </View>
    );
  }

  const item = query.data;
  const doneCount = item.modules.filter((m) => m.completed).length;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-6"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Stack.Screen options={{ title: item.topic }} />

      <View className="gap-2 rounded-2xl border border-border bg-card p-5">
        <Text className="text-xs font-medium uppercase tracking-wide text-primary">
          Tingkat {item.level} · {doneCount}/{item.modules.length} selesai
        </Text>
        <Text className="text-2xl font-semibold tracking-tight">
          {item.topic}
        </Text>
        <Text className="text-sm leading-6 text-muted-foreground">
          {item.summary}
        </Text>
      </View>

      <View className="gap-3">
        <Text className="text-base font-semibold">
          Daftar Modul (ketuk untuk belajar)
        </Text>
        {item.modules.map((mod, index) => (
          <View
            key={mod.id}
            testID={`module-${mod.id}`}
            className={cn(
              "gap-2.5 rounded-xl border p-4",
              mod.completed
                ? "border-primary/40 bg-primary/5"
                : "border-border bg-card",
            )}
          >
            <View className="flex-row items-start gap-3">
              <Pressable
                aria-label={`Tandai modul ${mod.title}`}
                onPress={() =>
                  toggle.mutate({ moduleId: mod.id, completed: !mod.completed })
                }
                className="p-0.5 active:opacity-70"
              >
                <Icon
                  as={mod.completed ? CheckCircle2 : Circle}
                  size={20}
                  className={
                    mod.completed
                      ? "mt-0.5 text-primary"
                      : "mt-0.5 text-muted-foreground"
                  }
                />
              </Pressable>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/lesson",
                    params: { curriculumId: item.id, moduleId: mod.id },
                  })
                }
                className="flex-1 flex-row items-start justify-between gap-2 active:opacity-75"
              >
                <View className="flex-1 gap-1">
                  <Text
                    className={cn(
                      "text-base font-semibold",
                      mod.completed && "line-through text-muted-foreground",
                    )}
                  >
                    {index + 1}. {mod.title}
                  </Text>
                  <Text className="text-sm leading-5 text-muted-foreground">
                    {mod.summary}
                  </Text>
                  <View className="mt-1 gap-0.5">
                    {mod.objectives.map((obj, idx) => (
                      <Text
                        key={`${mod.id}-obj-${idx}`}
                        className="text-xs leading-5 text-muted-foreground"
                      >
                        • {obj}
                      </Text>
                    ))}
                  </View>
                </View>
                <Icon
                  as={ChevronRight}
                  size={18}
                  className="mt-0.5 text-muted-foreground"
                />
              </Pressable>
            </View>
          </View>
        ))}
      </View>

      {item.sources.length > 0 && (
        <View className="gap-2 rounded-xl border border-border bg-card p-4">
          <Text className="text-sm font-semibold">Sumber Referensi</Text>
          {item.sources.map((src) => (
            <Pressable
              key={src.url}
              onPress={() => void Linking.openURL(src.url)}
              className="flex-row items-center gap-2 py-1 active:opacity-70"
            >
              <Icon as={ExternalLink} size={14} className="text-primary" />
              <Text
                numberOfLines={1}
                className="flex-1 text-sm text-primary underline"
              >
                {src.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
