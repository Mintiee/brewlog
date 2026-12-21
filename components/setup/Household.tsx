"use client";
import { Row, Section, TextInput } from "@/components/kit";
import { useAppSelector } from "@/lib/store/AppContext";
import { Item } from "./Item";
import { useConfig } from "./useConfig";
import css from "./setup.module.css";

export function Household() {
  const name = useAppSelector((s) => s.profile.name);
  const { config, update } = useConfig();
  return (
    <Section title="Household">
      {/* Renaming and switching accounts aren't built, so the name is read only. */}
      <Row title="You" end={name || "You"} />
      <Item id="taster" title="Second taster" value={config.taster2 || "Not set"}>
        <TextInput value={config.taster2} onChange={(e) => update({ taster2: e.target.value })} placeholder="Their name" aria-label="Second taster’s name" />
        <p className={css.hint}>Shown when you add a second rating to a brew.</p>
      </Item>
      <p className={css.hint}>You and your household share one shelf and brew log. Each rates and logs as themselves.</p>
    </Section>
  );
}
