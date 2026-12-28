import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Select } from "../../components/ui";
import { keyFetch, type MediaModel } from "./api";

/** The models of one media type that this key may use, and the picked one. */
export function useMediaModels(apiKey: string, kind: string) {
  const query = useQuery({
    queryKey: ["portal-media-models", kind, apiKey],
    queryFn: async () => ((await (await keyFetch(apiKey, `/v1/models/${kind}`)).json()).data ?? []) as MediaModel[],
    staleTime: 60_000,
  });
  const [picked, setPicked] = useState("");
  const model = query.data?.find((m) => m.id === picked) ?? query.data?.[0];
  return { ...query, model, setPicked };
}

export function MediaModelSelect({ models, value, onChange, unit }: {
  models: MediaModel[];
  value: MediaModel;
  onChange: (id: string) => void;
  unit: string;
}) {
  const uid = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={uid} className="block text-[12.5px] font-medium text-fg">Model</label>
      <Select id={uid} value={value.id} onChange={(e) => onChange(e.target.value)} className="h-9">
        {models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
      </Select>
      {!!value.price_per_request_usd && <p className="text-[12px] text-fg-muted">${value.price_per_request_usd} per {unit}</p>}
    </div>
  );
}
