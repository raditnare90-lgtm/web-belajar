import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { Stack } from "expo-router";
import { CheckCircle2, Code2, RefreshCw } from "lucide-react-native";
import { siteConfig } from "@starter/shared/site";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { API_URL } from "@/lib/api-url";
import { authClient } from "@/lib/auth-client";

export default function DevScreen() {
  const { data: session } = authClient.useSession();
  const [status, setStatus] = useState<"idle" | "checking" | "ok" | "error">(
    "idle",
  );
  const [errorText, setErrorText] = useState("");

  async function checkHealth() {
    setStatus("checking");
    setErrorText("");
    try {
      await apiFetch<{ status: string }>("/api/health");
      setStatus("ok");
    } catch (err) {
      setStatus("error");
      setErrorText(errorMessage(err));
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-6"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Stack.Screen options={{ title: `Dev · ${siteConfig.developer}` }} />

      <View className="gap-2 rounded-2xl border border-border bg-card p-5">
        <View className="flex-row items-center gap-2">
          <Icon as={Code2} size={18} className="text-primary" />
          <Text className="text-xs font-medium uppercase tracking-wide text-primary">
            Developer Menu
          </Text>
        </View>
        <Text className="text-2xl font-semibold tracking-tight">
          {siteConfig.developer}
        </Text>
        <Text className="text-sm leading-5 text-muted-foreground">
          Pengembang aplikasi {siteConfig.name}. {siteConfig.description}
        </Text>
      </View>

      <View className="gap-3 rounded-2xl border border-border bg-card p-5">
        <Text className="text-base font-semibold">Info Aplikasi</Text>
        <InfoRow label="Nama APK" value={siteConfig.name} />
        <InfoRow label="Developer" value={siteConfig.developer} />
        <InfoRow label="Server API" value={API_URL} />
        {session ? (
          <InfoRow label="Akun Aktif" value={session.user.email} />
        ) : null}
      </View>

      <View className="gap-3 rounded-2xl border border-border bg-card p-5">
        <Text className="text-base font-semibold">Konfigurasi AI & Server</Text>
        <Text className="text-sm leading-5 text-muted-foreground">
          Atur GEMINI_API_KEY di file .env.local (lokal) atau Environment
          Variables pada platform deploy Anda. Key hanya disimpan di server.
        </Text>

        {status === "ok" ? (
          <View className="flex-row items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3">
            <Icon as={CheckCircle2} size={16} className="text-primary" />
            <Text className="text-sm font-medium text-primary">
              Server API terhubung (200 OK)
            </Text>
          </View>
        ) : null}

        {status === "error" ? (
          <Text
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {errorText}
          </Text>
        ) : null}

        <Button
          variant="outline"
          disabled={status === "checking"}
          onPress={() => void checkHealth()}
        >
          {status === "checking" ? (
            <ActivityIndicator />
          ) : (
            <Icon as={RefreshCw} size={15} className="text-foreground" />
          )}
          <Text>
            {status === "checking" ? "Mengecek…" : "Cek Koneksi API"}
          </Text>
        </Button>
      </View>
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-4 border-b border-border/60 pb-2 last:border-b-0 last:pb-0">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text
        numberOfLines={1}
        className="max-w-[65%] text-right text-sm font-medium text-foreground"
      >
        {value}
      </Text>
    </View>
  );
}
