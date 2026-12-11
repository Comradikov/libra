import { useLayoutEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import { api, message, useApp } from "./core";

const artwork = import.meta.glob<string>("./theme-art/*.svg", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});

function artFor(id = "blue") {
  return artwork[`./theme-art/${id}.svg`] ?? artwork["./theme-art/blue.svg"];
}

export type Appearance = {
  selected: string;
  palettes: Record<
    string,
    {
      name: string;
      accent: string;
      paper: string;
      highlight: string;
    }
  >;
};

export function TeacherCover({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const { teacherTheme } = useApp();
  const url = artFor(teacherTheme);
  return (
    <header className={`teacher-cover ${className}`}>
      <div className="cover-copy">{children}</div>
      <div className="cover-art" aria-hidden="true">
        <svg key={url} viewBox="0 0 240 144" focusable="false">
          <use href={url + "#setting"} />
          <use className="scene-subject" href={url + "#subject"} />
          <use className="scene-detail" href={url + "#detail"} />
        </svg>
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
    root.style.setProperty("--teacher-accent", palette.accent);
    root.style.setProperty("--cover-paper", palette.paper ?? "#dbd4fa");
    root.style.setProperty("--cover-highlight", palette.highlight ?? "#ffbc83");
    if (bar) bar.content = palette.accent;
    return () => {
      delete root.dataset.teacherTheme;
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
        {Object.entries(appearance.palettes).map(([id, { name, accent }]) => (
          <label
            key={id}
            style={
              {
                "--swatch": accent,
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
                <img
                  src={artFor(id)}
                  alt=""
                  width={100}
                  height={60}
                  loading="lazy"
                />
                {choice.selected === id && <Check className="theme-check" />}
              </span>
              <span className="theme-name">{name}</span>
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
