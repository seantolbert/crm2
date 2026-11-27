"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { saveSettings, type SettingsInput } from "@/features/settings/actions";

type Values = {
  display_name: string;
  default_city: string;
  default_state: string;
  default_deal_value: number;
  default_monthly_value: number;
  timezone: string;
  travel_mode: "walking" | "driving";
  visit_minutes: number;
};

export function SettingsForm({ initial, timezones }: { initial: Values; timezones: string[] }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((p) => ({ ...p, [k]: value }));

  return (
    <form
      className="mt-6 flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveSettings(v as SettingsInput);
          if (res.ok) {
            setErrors({});
            toast.success("Settings saved");
          } else {
            setErrors(res.fieldErrors ?? {});
            toast.error(res.error);
          }
        });
      }}
    >
      <section className="flex flex-col gap-4">
        <h2 className="eyebrow">You</h2>
        <Field label="Display name" htmlFor="display_name" error={errors.display_name}>
          <Input id="display_name" value={v.display_name} onChange={(e) => set("display_name", e.target.value)} autoComplete="name" />
        </Field>
        <div className="grid grid-cols-[1fr_96px] gap-2">
          <Field label="Territory city" htmlFor="default_city" error={errors.default_city}>
            <Input id="default_city" value={v.default_city} onChange={(e) => set("default_city", e.target.value)} />
          </Field>
          <Field label="State" htmlFor="default_state" error={errors.default_state}>
            <Input id="default_state" value={v.default_state} onChange={(e) => set("default_state", e.target.value)} />
          </Field>
        </div>
        <Field label="Time zone" htmlFor="timezone" error={errors.timezone}>
          <NativeSelect id="timezone" tone="ground" value={v.timezone} onChange={(e) => set("timezone", e.target.value)}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, " ")}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="eyebrow">New deal defaults</h2>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Project value ($)" htmlFor="ddv" error={errors.default_deal_value}>
            <Input id="ddv" inputMode="decimal" className="tnum" value={v.default_deal_value} onChange={(e) => set("default_deal_value", e.target.value as unknown as number)} />
          </Field>
          <Field label="Recurring ($/mo)" htmlFor="dmv" error={errors.default_monthly_value}>
            <Input id="dmv" inputMode="decimal" className="tnum" value={v.default_monthly_value} onChange={(e) => set("default_monthly_value", e.target.value as unknown as number)} />
          </Field>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="eyebrow">Routes</h2>
        <Field label="Travel mode">
          <Segmented
            label="Travel mode"
            value={v.travel_mode}
            onChange={(m) => set("travel_mode", m)}
            options={[
              { value: "walking", label: "Walking" },
              { value: "driving", label: "Driving" },
            ]}
          />
        </Field>
        <Field label="Minutes per visit" htmlFor="vm" hint="Used for “time left” on today's route." error={errors.visit_minutes}>
          <Input id="vm" inputMode="numeric" className="tnum" value={v.visit_minutes} onChange={(e) => set("visit_minutes", e.target.value as unknown as number)} />
        </Field>
      </section>

      <Button type="submit" variant="primary" size="xl" pending={pending} pendingLabel="Saving" className="w-full">
        Save settings
      </Button>
    </form>
  );
}
