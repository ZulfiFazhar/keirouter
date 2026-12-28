import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { api } from "../../lib/api";
import { useToast } from "../../components/Toast";
import { ErrorBanner, Skeleton } from "../../components/ui";
import { FormField, SaveBar, SettingsCard, inputClass } from "./shared";

// Mirrors the server's rule (identity/prefix.go).
export const KEY_PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,14}[_-]$/;

export function KeyPrefixCard() {
  const qc = useQueryClient();
  const toast = useToast();
  const saved = useQuery({ queryKey: ["api-key-prefix"], queryFn: () => api.keyPrefix() });
  // Null while untouched, so the field follows the saved value.
  const [draft, setDraft] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (prefix: string) => api.updateKeyPrefix(prefix),
    onSuccess: (data) => {
      qc.setQueryData(["api-key-prefix"], data);
      setDraft(null);
      toast.success("Key prefix saved", `New API keys start with ${data.prefix}`);
    },
    onError: (e: Error) => toast.error("Key prefix save failed", e.message),
  });

  if (saved.isError) return <ErrorBanner message={`Couldn't load the key prefix: ${saved.error.message}`} />;
  if (!saved.data) return <Skeleton className="h-44 w-full rounded-2xl" />;

  const value = draft ?? saved.data.prefix;
  const dirty = value !== saved.data.prefix;
  const valid = KEY_PREFIX_PATTERN.test(value);
  const submit = () => {
    if (dirty && valid && !save.isPending) save.mutate(value);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <SettingsCard
        icon={KeyRound}
        title="API key prefix"
        description="Applies to keys created from now on. Existing keys keep working"
        footer={
          <SaveBar
            dirty={dirty}
            canSave={valid}
            saving={save.isPending}
            onDiscard={() => {
              setDraft(null);
              save.reset();
            }}
            onSave={submit}
            error={save.isError ? save.error.message : undefined}
            saveLabel="Save prefix"
          />
        }
      >
        <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2">
          <FormField
            label="Prefix"
            htmlFor="key-prefix"
            hint={
              <>
                New keys look like <span className="break-all font-mono text-fg">{value}AbC1dEf2…</span>
              </>
            }
            error={valid ? undefined : "2 to 16 letters, digits, _ or -, ending in _ or -."}
          >
            <input
              id="key-prefix"
              value={value}
              onChange={(e) => {
                setDraft(e.target.value);
                if (save.isError) save.reset();
              }}
              maxLength={16}
              spellCheck={false}
              autoComplete="off"
              className={`${inputClass} font-mono`}
            />
          </FormField>
        </div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </SettingsCard>
    </form>
  );
}
