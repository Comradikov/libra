import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { AnchorHTMLAttributes, FormEvent, ReactNode } from "react";
import {
  AlertCircle,
  FileText,
  FolderOpen,
  LoaderCircle,
  X,
} from "lucide-react";
import type { User, Material } from "./model";
import { fileUrl, materialUrl, size } from "./model";
import { Download } from "lucide-react";

export class ApiError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const multipart = body instanceof FormData;
  const res = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers:
      body && !multipart ? { "Content-Type": "application/json" } : undefined,
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined,
  });
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("egelinavi-session-ended"));
    const err = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      typeof err.detail === "string"
        ? err.detail
        : res.status === 413
          ? "Файл слишком большой"
          : res.status === 429
            ? "Слишком много попыток. Попробуйте позже."
            : "Не удалось выполнить запрос",
    );
  }
  return res.json();
}
export const message = (e: unknown) =>
  e instanceof TypeError
    ? "Не удалось связаться с сервером"
    : e instanceof Error
      ? e.message
      : "Неизвестная ошибка";
export function useResource<T>(path: string | null, revision = 0) {
  const [tick, setTick] = useState(0);
  const key = JSON.stringify([path, revision, tick]);
  const [result, set] = useState<{ key: string; data?: T; error?: Error }>({
    key: "",
  });
  useEffect(() => {
    let active = true;
    if (path)
      api<T>(path)
        .then((data) => {
          if (active) set({ key, data });
        })
        .catch((error) => {
          if (active) set({ key, error });
        });
    return () => {
      active = false;
    };
  }, [path, key]);
  return {
    data: result.key === key ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    reload: () => setTick((n) => n + 1),
    update: (change: (data: T) => T) =>
      set((current) =>
        current.key === key && current.data !== undefined
          ? { ...current, data: change(current.data) }
          : current,
      ),
  };
}
export function go(href: string) {
  history.pushState(null, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export function Link({
  href = "/",
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (
          !e.defaultPrevented &&
          e.button === 0 &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey &&
          !e.altKey &&
          props.target !== "_blank"
        ) {
          e.preventDefault();
          go(href);
        }
      }}
    />
  );
}
type AppContext = {
  user: User | null;
  teacherTheme?: string;
  notify: (text: string) => void;
};
export const AppState = createContext<AppContext>(null!);
export const useApp = () => useContext(AppState);
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current!.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-head">
        <h2 id={id}>{title}</h2>
        <button className="icon" onClick={onClose} aria-label="Закрыть">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Form({
  submit,
  button,
  children,
  danger = false,
}: {
  submit: (f: FormData) => Promise<unknown>;
  button: string;
  children?: ReactNode;
  danger?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr("");
    try {
      await submit(f);
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={send}>
      {children}
      {err && (
        <div className="error" role="alert">
          {err}
        </div>
      )}
      <button
        disabled={busy}
        className={"btn " + (danger ? "danger" : "primary")}
        type="submit"
      >
        {busy && <LoaderCircle className="spin" />}
        {button}
      </button>
    </form>
  );
}
export function State({ error, retry }: { error?: Error; retry?: () => void }) {
  return error ? (
    <div className="state">
      <AlertCircle />
      <strong>{message(error)}</strong>
      {retry && (
        <button onClick={retry} className="btn">
          Повторить
        </button>
      )}
    </div>
  ) : (
    <div role="status" className="state">
      <LoaderCircle className="spin" />
      Загрузка…
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="state">
      <FolderOpen />
      <strong>{title}</strong>
      {children}
    </div>
  );
}
export function FileRow({
  m,
  token = "",
  controls,
}: {
  m: Material;
  token?: string;
  controls?: ReactNode;
}) {
  return (
    <div className="file-row">
      <Link href={materialUrl(m, token)} className="file-link">
        <span className={"file-icon " + (m.ext === "pdf" ? "pdf" : "")}>
          <FileText />
        </span>
        <span className="file-text">
          <strong>{m.name}</strong>
          <small>{m.course_title}</small>
        </span>
      </Link>
      <span className="file-type">{m.ext.toUpperCase()}</span>
      <span className="file-size">{size(m.size)}</span>
      {!m.visible && <span className="small muted">Скрыт</span>}
      <a
        className="icon"
        href={fileUrl(m.id, token, true)}
        aria-label={"Скачать " + m.name}
        title="Скачать"
      >
        <Download />
      </a>
      {controls}
    </div>
  );
}
export const val = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
