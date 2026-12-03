import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import {
  BookOpen,
  ChevronRight,
  Code2,
  Search,
  Trash2,
} from "lucide-react-native";
import { siteConfig } from "@starter/shared/site";
import type { CurriculumDto, CurriculumLevel } from "@starter/shared/types";
import { ListState } from "@/components/list-state";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import {
  useCurricula,
  useDeleteCurriculum,
  useGenerateCurriculum,
} from "@/features/curricula/hooks";
import { errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const LEVELS: { value: CurriculumLevel; label: string }[] = [
  { value: "pemula", label: "Pemula" },
  { value: "menengah", label: "Menengah" },
  { value: "lanjutan", label: "Lanjutan" },
];

export default function HomeScreen() {
  const router = useRouter();
  const curricula = useCurricula();
  const items = curricula.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <FlatList
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-6"
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <CurriculumCard item={item} />}
      ListHeaderComponent={
        <>
          <Stack.Screen
            options={{
              title: siteConfig.name,
              headerRight: () => (
                <View className="flex-row items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    accessibilityLabel={`Menu Dev ${siteConfig.developer}`}
                    onPress={() => router.push("/dev")}
                  >
                    <Icon as={Code2} size={15} className="text-foreground" />
                    <Text className="text-xs font-medium">
                      Dev · {siteConfig.developer}
                    </Text>
                  </Button>
                  <SignOutButton />
                </View>
              ),
            }}
          />
          <SearchCurriculumCard />
          <Text className="mt-2 text-base font-semibold">Kurikulum Saya</Text>
        </>
      }
      ListFooterComponent={
        <Text className="pt-4 text-center text-xs text-muted-foreground">
          {siteConfig.name} · oleh {siteConfig.developer}
        </Text>
      }
      ListEmptyComponent={
        <ListState
          loading={curricula.isPending}
          error={curricula.error}
          onRetry={() => void curricula.refetch()}
          empty="Belum ada kurikulum. Ketik topik belajar di atas untuk mencari kurikulum otomatis."
        />
      }
      onEndReached={() => {
        if (curricula.hasNextPage && !curricula.isFetchingNextPage)
          curricula.fetchNextPage();
      }}
      refreshControl={
        <RefreshControl
          refreshing={curricula.isRefetching && !curricula.isFetchingNextPage}
          onRefresh={() => void curricula.refetch()}
        />
      }
    />
  );
}

function SearchCurriculumCard() {
  const router = useRouter();
  const generate = useGenerateCurriculum();
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<CurriculumLevel>("pemula");

  async function onSubmit() {
    const trimmed = topic.trim();
    if (generate.isPending || trimmed.length < 2) return;
    try {
      const created = await generate.mutateAsync({ topic: trimmed, level });
      setTopic("");
      router.push(`/curriculum/${encodeURIComponent(created.id)}`);
    } catch {
      // Error renders below.
    }
  }

  return (
    <View
      className="gap-4 rounded-2xl border border-border bg-card p-5"
      aria-busy={generate.isPending}
    >
      <View className="gap-1">
        <Text className="text-lg font-semibold tracking-tight">
          Cari Kurikulum Akurat
        </Text>
        <Text className="text-sm leading-5 text-muted-foreground">
          Masukkan topik apa saja, sistem akan menyusun kurikulum terstruktur
          berdasarkan referensi terbaru.
        </Text>
      </View>

      <View className="gap-2">
        <Label nativeID="curriculum-topic-label">Topik belajar</Label>
        <Input
          aria-labelledby="curriculum-topic-label"
          testID="curriculum-topic-input"
          value={topic}
          onChangeText={setTopic}
          maxLength={160}
          placeholder="Contoh: Matematika SMA Kelas 10, Python Dasar"
          returnKeyType="search"
          onSubmitEditing={() => void onSubmit()}
        />
      </View>

      <View className="gap-2">
        <Label nativeID="curriculum-level-label">Tingkat</Label>
        <View
          aria-labelledby="curriculum-level-label"
          className="flex-row gap-2"
        >
          {LEVELS.map((opt) => {
            const active = level === opt.value;
            return (
              <Pressable
                key={opt.value}
                testID={`level-${opt.value}`}
                onPress={() => setLevel(opt.value)}
                className={cn(
                  "flex-1 items-center rounded-lg border px-3 py-2",
                  active
                    ? "border-primary bg-primary"
                    : "border-border bg-background",
                )}
              >
                <Text
                  className={cn(
                    "text-sm font-medium",
                    active ? "text-primary-foreground" : "text-foreground",
                  )}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {generate.error ? (
        <Text
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm leading-5 text-destructive"
        >
          {errorMessage(generate.error)}
        </Text>
      ) : null}

      <Button
        testID="generate-curriculum-button"
        onPress={() => void onSubmit()}
        disabled={generate.isPending || topic.trim().length < 2}
      >
        {generate.isPending ? (
          <ActivityIndicator className="text-primary-foreground" />
        ) : (
          <Icon as={Search} size={16} className="text-primary-foreground" />
        )}
        <Text>
          {generate.isPending ? "Mencari kurikulum…" : "Cari Kurikulum"}
        </Text>
      </Button>
    </View>
  );
}

function CurriculumCard({ item }: { item: CurriculumDto }) {
  const router = useRouter();
  const remove = useDeleteCurriculum();
  const doneCount = item.modules.filter((m) => m.completed).length;
  const totalCount = item.modules.length;
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <Pressable
      testID={`curriculum-card-${item.id}`}
      onPress={() => router.push(`/curriculum/${encodeURIComponent(item.id)}`)}
      className="gap-3 rounded-xl border border-border bg-card p-4 active:opacity-80"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Icon as={BookOpen} size={15} className="text-primary" />
            <Text className="text-xs font-medium capitalize text-primary">
              {item.level}
            </Text>
          </View>
          <Text className="text-base font-semibold">{item.topic}</Text>
          <Text
            numberOfLines={2}
            className="text-sm leading-5 text-muted-foreground"
          >
            {item.summary}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hapus kurikulum ${item.topic}`}
            disabled={remove.isPending}
            onPress={() => remove.mutate(item.id)}
          >
            <Icon as={Trash2} size={16} className="text-muted-foreground" />
          </Button>
          <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
        </View>
      </View>

      <View className="gap-1.5">
        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-muted-foreground">
            {doneCount}/{totalCount} modul selesai
          </Text>
          <Text className="text-xs font-medium text-muted-foreground">
            {percent}%
          </Text>
        </View>
        <View className="h-1.5 overflow-hidden rounded-full bg-muted">
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${percent}%` }}
          />
        </View>
      </View>
    </Pressable>
  );
}
