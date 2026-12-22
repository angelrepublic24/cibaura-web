"use client";

import { useTranslate } from "@/shared/i18n/use-translate";
import { useState } from "react";
import { CheckCircle2, KeyRound, ShieldAlert } from "lucide-react";
import {
  useClearIntegration,
  useIntegrations,
  useSetIntegration,
} from "@/modules/admin/hooks/admin.hook";
import type {
  IntegrationsView,
  SettingView,
} from "@/modules/admin/types/admin.types";
import { RoleGuard } from "@/shared/auth/guard";
import { ErrorState, LoadingState } from "@/shared/components/states";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

/**
 * /admin/settings/integrations — platform-admin managed, encrypted
 * third-party integration secrets (SendGrid, Stripe). Lets a root change keys
 * from the UI instead of editing .env; the resolved value chain everywhere is
 * DB (decrypted) ?? process.env fallback.
 *
 * SECURITY: the server never returns plaintext secrets — every field here only
 * shows a masked `preview` (last 4 chars for secrets, full value for
 * non-secrets). Writing a SECRET requires CONFIG_ENCRYPTION_KEY on the server;
 * when it's missing we disable secret saves and explain why. The /admin layout
 * already gates platform_admin; we wrap defensively.
 */

/** ISO datetime → "Aug 1, 2026, 3:04 PM". */
function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function SourceChip({ source }: { source: SettingView["source"] }) {
  const tr = useTranslate();
  if (source === "db") return <Badge variant="success">{tr("Configured")}</Badge>;
  if (source === "env") return <Badge variant="secondary">{tr("Env default")}</Badge>;
  return <Badge variant="outline">{tr("Not set")}</Badge>;
}

export default function AdminIntegrationsPage() {
  const tr = useTranslate();
  const query = useIntegrations();

  return (
    <RoleGuard allow={["platform_admin"]}>
      <div>
        <div>
          <h1 className="font-display text-2xl text-foreground">{tr("Integrations")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Configure third-party API keys without editing the server's")}{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code>{tr(". Secrets are encrypted at rest — once saved, only the last few characters are ever shown. A stored value overrides the environment default; clear it to fall back to the environment.")}
          </p>
        </div>

        <div className="mt-6">
          {query.isPending ? (
            <LoadingState label={tr("Loading integrations…")} />
          ) : query.isError ? (
            <ErrorState
              title={tr("Could not load integrations")}
              message={(query.error as Error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <IntegrationsContent data={query.data} />
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

function IntegrationsContent({ data }: { data: IntegrationsView }) {
  const tr = useTranslate();
  return (
    <div className="space-y-6">
      {!data.masterKeyConfigured ? (
        <div
          className="flex items-start gap-3 rounded-[var(--radius)] border border-warning/40 bg-warning-soft px-4 py-3"
          role="alert"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div className="text-sm">
            <p className="font-medium text-foreground">
              {tr("Encryption key not configured")}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {tr("Set")}{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                CONFIG_ENCRYPTION_KEY
              </code>{" "}
              {tr("on the server before saving any secret. Until then, secret fields below are read-only (they still resolve from the environment). Non-secret fields can still be edited.")}
            </p>
          </div>
        </div>
      ) : null}

      {data.groups.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {tr("No integrations are available.")}
          </CardContent>
        </Card>
      ) : (
        data.groups.map((group) => (
          <Card key={group.group}>
            <CardHeader>
              <CardTitle>{tr(group.label)}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {group.items.map((item) => (
                  <SettingRow
                    key={item.key}
                    item={item}
                    masterKeyConfigured={data.masterKeyConfigured}
                  />
                ))}
              </ul>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function SettingRow({
  item,
  masterKeyConfigured,
}: {
  item: SettingView;
  masterKeyConfigured: boolean;
}) {
  const tr = useTranslate();
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  // Both hooks refetch the list (a secret is never readable, so the response
  // cannot be patched in); this row owns its own box and its "saved" note.
  const setIntegration = useSetIntegration();
  const clearIntegration = useClearIntegration();

  const save = {
    isPending: setIntegration.isPending,
    error: setIntegration.error,
    reset: setIntegration.reset,
    mutate: () =>
      setIntegration.mutate(
        { key: item.key, value },
        {
          onSuccess: () => {
            setValue("");
            setEditing(false);
            setSaved(true);
          },
        },
      ),
  };

  const clear = {
    isPending: clearIntegration.isPending,
    error: clearIntegration.error,
    reset: clearIntegration.reset,
    mutate: () =>
      clearIntegration.mutate(item.key, {
        onSuccess: () => setSaved(false),
      }),
  };

  // Saving a secret requires the server-side master key; non-secrets never do.
  const writeBlocked = item.secret && !masterKeyConfigured;
  const canSave = value.trim() !== "" && !writeBlocked && !save.isPending;
  const busy = save.isPending || clear.isPending;

  return (
    <li className="px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">{tr(item.label)}</span>
            <SourceChip source={item.source} />
            {item.secret ? (
              <Badge variant="accent">
                <KeyRound className="h-3 w-3" />
                {tr("Secret")}
              </Badge>
            ) : null}
          </div>

          <div className="mt-1 text-xs text-muted-foreground">
            {item.configured ? (
              <span className="font-mono text-foreground">
                {item.preview ?? "—"}
              </span>
            ) : (
              <span>{tr("Not configured.")}</span>
            )}
            {item.source === "db" && item.updatedAt ? (
              <span className="ml-2">
                {tr("Updated")}{" "}{fmtDateTime(item.updatedAt)}
              </span>
            ) : null}
            {item.source === "env" ? (
              <span className="ml-2">{tr("Resolved from environment default.")}</span>
            ) : null}
            {item.source === "unset" && !item.envAvailable ? (
              <span className="ml-2">{tr("No environment fallback available.")}</span>
            ) : null}
          </div>
        </div>

        {!editing ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={writeBlocked}
              onClick={() => {
                save.reset();
                setSaved(false);
                setEditing(true);
              }}
            >
              {item.source === "db" ? tr("Replace") : tr("Set value")}
            </Button>
            {item.source === "db" ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  clear.reset();
                  clear.mutate();
                }}
              >
                {clear.isPending ? tr("Clearing…") : tr("Use environment default")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {editing ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) save.mutate();
          }}
        >
          <Label htmlFor={`set-${item.key}`} className="text-xs">
            {tr("New value")}
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id={`set-${item.key}`}
              type={item.secret ? "password" : "text"}
              autoComplete="off"
              spellCheck={false}
              className="max-w-md flex-1"
              placeholder={
                item.secret ? tr("Paste the new secret") : tr("Enter a value")
              }
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={writeBlocked || save.isPending}
            />
            <Button type="submit" size="sm" disabled={!canSave}>
              {save.isPending ? tr("Saving…") : tr("Save")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={save.isPending}
              onClick={() => {
                save.reset();
                setValue("");
                setEditing(false);
              }}
            >
              {tr("Cancel")}
            </Button>
          </div>
          {writeBlocked ? (
            <p className="text-xs text-warning">
              {tr("Set CONFIG_ENCRYPTION_KEY on the server to save this secret.")}
            </p>
          ) : item.secret ? (
            <p className="text-xs text-muted-foreground">
              {tr("The value is sent once and stored encrypted; it can never be read back — only replaced.")}
            </p>
          ) : null}
        </form>
      ) : null}

      {save.error ? (
        <p className="mt-2 text-sm text-destructive">
          {save.error.message}
        </p>
      ) : null}
      {clear.error ? (
        <p className="mt-2 text-sm text-destructive">
          {clear.error.message}
        </p>
      ) : null}
      {saved ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-success">
          <CheckCircle2 className="h-4 w-4" />
          {tr("Saved.")}
        </p>
      ) : null}
    </li>
  );
}
