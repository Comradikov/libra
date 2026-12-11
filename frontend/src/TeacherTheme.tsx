import { useLayoutEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import { api, message } from "./core";

export type Appearance = {
  selected: string;
  palettes: Record<
    string,
    {
      name: string;
      accent: string;
      paper: string;
      highlight: string;
      motif: "spines" | "fan" | "arches";
    }
  >;
};

export function TeacherCover({
  children,
  className = "",
  artKey,
}: {
  children: ReactNode;
  className?: string;
  artKey?: string;
}) {
  return (
    <header className={`teacher-cover ${className}`}>
      <div className="cover-copy">{children}</div>
      <div className="cover-art" key={artKey} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </header>
  );
}

export function useTeacherTheme(
  appearance: Appearance | undefined,
  onSaved: (theme: string) => void,
) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const selected = pending ?? appearance?.selected;
  const palette = selected ? appearance?.palettes[selected] : undefined;

  useLayoutEffect(() => {
    if (!palette) return;
    const root = document.documentElement;
    const bar = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    const previous = bar?.content;
    root.dataset.teacherTheme = selected;
    root.dataset.coverMotif = palette.motif ?? "fan";
    root.style.setProperty("--teacher-accent", palette.accent);
    root.style.setProperty("--cover-paper", palette.paper ?? "#dbd4fa");
    root.style.setProperty("--cover-highlight", palette.highlight ?? "#ffbc83");
    if (bar) bar.content = palette.accent;
    return () => {
      delete root.dataset.teacherTheme;
      delete root.dataset.coverMotif;
      root.style.removeProperty("--teacher-accent");
      root.style.removeProperty("--cover-paper");
      root.style.removeProperty("--cover-highlight");
      if (bar && previous !== undefined) bar.content = previous;
    };
  }, [palette, selected]);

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
        {Object.entries(appearance.palettes).map(
          ([id, { name, accent, paper, highlight }]) => (
            <label
              key={id}
              style={
                {
                  "--swatch": accent,
                  "--chip-paper": paper,
                  "--chip-highlight": highlight,
                } as CSSProperties
              }
            >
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
                  {choice.selected === id && <Check className="theme-check" />}
                </span>
                {name}
              </span>
            </label>
          ),
        )}
      </div>
      {choice.error && (
        <p className="error" role="alert">
          {choice.error}
        </p>
      )}
    </fieldset>
  );
}
