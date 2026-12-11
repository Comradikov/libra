import { useLayoutEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { api, message } from "./core";

export type Appearance = {
  selected: string;
  palettes: Record<string, { name: string; accent: string }>;
};

export function useTeacherTheme(
  appearance: Appearance | undefined,
  onSaved: (theme: string) => void,
) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const selected = pending ?? appearance?.selected;
  const accent =
    selected && selected !== "blue"
      ? appearance?.palettes[selected]?.accent
      : undefined;

  useLayoutEffect(() => {
    if (!accent) return;
    const root = document.documentElement;
    const bar = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    const previous = bar?.content;
    root.dataset.teacherTheme = selected;
    root.style.setProperty("--teacher-accent", accent);
    if (bar) bar.content = accent;
    return () => {
      delete root.dataset.teacherTheme;
      root.style.removeProperty("--teacher-accent");
      if (bar && previous !== undefined) bar.content = previous;
    };
  }, [accent, selected]);

  async function choose(id: string) {
    if (!appearance || pending || id === appearance.selected) return;
    setPending(id);
    setError("");
    try {
      const result = await api<{ theme: string }>("/teacher/theme", "PUT", {
        theme: id,
      });
      onSaved(result.theme);
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(null);
    }
  }

  return { selected, choose, busy: pending !== null, error };
}

export function ThemePicker({
  appearance,
  choice,
}: {
  appearance: Appearance;
  choice: ReturnType<typeof useTeacherTheme>;
}) {
  return (
    <fieldset className="theme-picker" aria-busy={choice.busy}>
      <legend>Цветовая тема</legend>
      <div className="theme-options">
        {Object.entries(appearance.palettes).map(([id, { name, accent }]) => (
          <label key={id} style={{ "--swatch": accent } as CSSProperties}>
            <input
              type="radio"
              name="teacher-theme"
              value={id}
              checked={choice.selected === id}
              aria-disabled={choice.busy}
              onChange={() => choice.choose(id)}
            />
            <span className="theme-chip">
              <span className="theme-swatch" aria-hidden="true">
                {choice.selected === id && <Check />}
              </span>
              {name}
            </span>
          </label>
        ))}
      </div>
      {choice.error && (
        <p className="error" role="alert">
          {choice.error}
        </p>
      )}
    </fieldset>
  );
}
