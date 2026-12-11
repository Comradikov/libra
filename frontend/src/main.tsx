import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  ChevronDown,
  Download,
  FolderClosed,
  KeyRound,
  Layers3,
  LibraryBig,
} from "lucide-react";
import {
  api,
  AppState,
  Form,
  go,
  Link,
  Modal,
  State,
  useResource,
  val,
} from "./core";
import type { User } from "./model";
import { LibraryPage } from "./Library";
import { CoursePage, MaterialPage, SharedPage } from "./Course";
import { Keys } from "./Keys";
import { TeacherCover, ThemePicker, useTeacherTheme } from "./TeacherTheme";
import type { Appearance } from "./TeacherTheme";
import { useInstallPrompt } from "./pwa";
import "./style.css";
import "./teacher.css";

function Entrance({
  teacherFirst,
  done,
  children,
}: {
  teacherFirst: boolean;
  done: () => void;
  children: ReactNode;
}) {
  const [teacher, setTeacher] = useState(teacherFirst);
  return (
    <section className="entrance">
      <div className="entrance-symbol">
        <LibraryBig />
      </div>
      <h1>Учебная библиотека</h1>
      <div className="auth-switch" role="group" aria-label="Способ входа">
        <button
          type="button"
          aria-pressed={!teacher}
          onClick={() => setTeacher(false)}
        >
          Ученик
        </button>
        <button
          type="button"
          aria-pressed={teacher}
          onClick={() => setTeacher(true)}
        >
          Преподаватель
        </button>
      </div>
      <p>
        {teacher
          ? "Введите свою почту и пароль Egelinavi."
          : "Введите ключ от преподавателя, чтобы открыть материалы."}
      </p>
      <Form
        key={String(teacher)}
        button={teacher ? "Войти" : "Открыть библиотеку"}
        submit={async (f) => {
          if (teacher)
            await api("/auth/teacher", "POST", {
              email: val(f, "email"),
              password: String(f.get("password")),
            });
          else await api("/auth/redeem", "POST", { code: val(f, "code") });
          done();
        }}
      >
        {teacher ? (
          <>
            <label>
              Gmail-логин
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
              />
            </label>
            <label>
              Пароль Egelinavi
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                maxLength={256}
              />
            </label>
          </>
        ) : (
          <label>
            Ключ доступа
            <input
              name="code"
              className="code-input"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              required
              pattern="[A-Za-z0-9]{8}"
              minLength={8}
              maxLength={8}
              placeholder="8 букв и цифр"
              title="8 латинских букв и цифр"
            />
          </label>
        )}
      </Form>
      {children}
    </section>
  );
}

function App() {
  const [path, setPath] = useState(location.pathname + location.search);
  const [profile, setProfile] = useState(false),
    [toast, setToast] = useState("");
  const me = useResource<{ user: User | null; appearance?: Appearance }>(
    "/auth/me",
  );
  const install = useInstallPrompt();
  const user = me.data?.user ?? null;
  const appearance = user?.role === "teacher" ? me.data?.appearance : undefined;
  const theme = useTeacherTheme(appearance, (selected) => {
    me.update((data) =>
      data.appearance
        ? { ...data, appearance: { ...data.appearance, selected } }
        : data,
    );
  });
  useEffect(() => {
    const move = () => {
      setPath(location.pathname + location.search);
      setProfile(false);
    };
    const expired = () => {
      setProfile(false);
      me.reload();
    };
    addEventListener("popstate", move);
    addEventListener("egelinavi-session-ended", expired);
    return () => {
      removeEventListener("popstate", move);
      removeEventListener("egelinavi-session-ended", expired);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(""), 3200);
      return () => clearTimeout(id);
    }
  }, [toast]);
  const [pathname, search] = path.split("?");
  const query = new URLSearchParams(search);
  const token = query.get("share") ?? "";
  const c = pathname.match(/^\/courses\/(\d+)\/?$/),
    m = pathname.match(/^\/materials\/(\d+)\/?$/),
    s = pathname.match(/^\/s\/([\w-]+)\/?$/);
  const activeNav =
    pathname === "/keys"
      ? "/keys"
      : pathname === "/my" || pathname.startsWith("/courses")
        ? "/courses"
        : "/";
  const pages = [
    { url: "/", title: "Материалы", Icon: LibraryBig },
    { url: "/courses", title: "Курсы", Icon: FolderClosed },
    ...(user?.role === "teacher"
      ? [{ url: "/keys", title: "Ключи", Icon: KeyRound }]
      : []),
  ];
  const teacherFirst = pathname === "/" && query.get("role") === "teacher";
  const login = !user || (teacherFirst && user.role !== "teacher");
  const installButton = install && (
    <button
      type="button"
      className="btn install-btn"
      onClick={() => {
        install().catch(() =>
          setToast("Откройте меню браузера для установки приложения."),
        );
      }}
    >
      <Download /> Установить приложение
    </button>
  );
  return (
    <AppState.Provider
      value={{ user, teacherTheme: theme.selected, notify: setToast }}
    >
      <header className="topbar">
        <div className="top-inner">
          <Link href="/" className="brand">
            {appearance ? (
              <span className="teacher-mark" aria-hidden="true">
                <Layers3 />
              </span>
            ) : (
              <img src="/favicon.svg" alt="" width={34} height={34} />
            )}
            Egelinavi
          </Link>
          {user && !login && (
            <>
              <nav aria-label="Основная навигация">
                {pages.map(({ url, title, Icon }) => (
                  <Link
                    key={url}
                    href={url}
                    className={activeNav === url ? "active" : ""}
                    aria-current={activeNav === url ? "page" : undefined}
                  >
                    <Icon />
                    {title}
                  </Link>
                ))}
              </nav>
              <div className="account">
                <button className="user-btn" onClick={() => setProfile(true)}>
                  <span className="avatar">{user.name[0]}</span>
                  <span>{user.name}</span>
                  <ChevronDown />
                </button>
              </div>
            </>
          )}
        </div>
      </header>
      <main className="shell" key={path}>
        {!me.data ? (
          <State error={me.error} retry={me.reload} />
        ) : login ? (
          <Entrance
            teacherFirst={teacherFirst}
            done={() => {
              if (teacherFirst) go("/");
              me.reload();
            }}
          >
            {installButton}
          </Entrance>
        ) : ["/", "/materials", "/my", "/courses"].includes(pathname) ? (
          <LibraryPage
            page={
              pathname === "/my"
                ? "my"
                : pathname === "/courses"
                  ? "courses"
                  : "files"
            }
          />
        ) : pathname === "/keys" && user.role === "teacher" ? (
          <Keys />
        ) : c ? (
          <CoursePage cid={Number(c[1])} token={token} />
        ) : m ? (
          <MaterialPage mid={Number(m[1])} token={token} />
        ) : s ? (
          <SharedPage token={s[1]} />
        ) : (
          <div className="access-panel">
            <h1>Страница не найдена</h1>
            <Link className="btn" href="/">
              В библиотеку
            </Link>
          </div>
        )}
      </main>
      {profile && user && (
        <Modal title="Личный кабинет" onClose={() => setProfile(false)}>
          {appearance ? (
            <TeacherCover className="profile-cover">
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </TeacherCover>
          ) : (
            <div className="profile">
              <span className="avatar">{user.name[0]}</span>
              <div>
                <strong>{user.name}</strong>
                {user.role === "teacher" && <small>{user.email}</small>}
              </div>
            </div>
          )}
          {appearance && <ThemePicker appearance={appearance} choice={theme} />}
          <Link href="/my" className="btn full">
            <FolderClosed />
            Мои курсы
          </Link>
          {installButton}
          <Form
            button="Выйти"
            submit={async () => {
              await api("/auth/logout", "POST");
              setProfile(false);
              go("/");
              me.reload();
            }}
          >
            {user.role === "student" && (
              <small>
                После выхода потребуется новый ключ от преподавателя.
              </small>
            )}
          </Form>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </AppState.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
