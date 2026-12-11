import { useState } from "react";
import {
  ChevronRight,
  FolderClosed,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { Empty, FileRow, Link, State, useApp, useResource } from "./core";
import { CourseEditor, MaterialEditor } from "./Manage";
import type { Library } from "./model";
import { plural } from "./model";
import { TeacherCover } from "./TeacherTheme";

export function LibraryPage({ page }: { page: "files" | "courses" | "my" }) {
  const { user } = useApp();
  const mine = page === "my";
  const files = page === "files";
  const { data, error, reload } = useResource<Library>(
    mine && !user ? null : "/library" + (mine ? "?mine=true" : ""),
    user?.id,
  );
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const q = query.trim().toLocaleLowerCase("ru");
  const courses = (data?.courses ?? []).filter((c) =>
    c.title.toLocaleLowerCase("ru").includes(q),
  );
  const materials = (data?.materials ?? []).filter((m) =>
    (m.name + "." + m.ext + " " + m.course_title)
      .toLocaleLowerCase("ru")
      .includes(q),
  );
  const hasItems = files ? !!data?.materials.length : !!data?.courses.length;
  const title = files ? "Материалы" : mine ? "Мои курсы" : "Курсы";
  const teacher = user?.role === "teacher";
  const Heading = teacher ? TeacherCover : "div";

  return (
    <section className="library-workspace">
      <Heading className="section-heading">
        <h1>{title}</h1>
        {teacher && data && (
          <p className="cover-meta">
            {files
              ? plural(data.materials.length, "файл", "файла", "файлов")
              : plural(data.courses.length, "курс", "курса", "курсов")}
          </p>
        )}
        {teacher ? (
          <button className="btn primary" onClick={() => setEditing(true)}>
            {files ? <Upload /> : <Plus />}
            {files ? "Загрузить файл" : "Создать курс"}
          </button>
        ) : null}
      </Heading>
      {hasItems && (
        <div className="search-field">
          <Search />
          <input
            aria-label="Поиск по названию"
            placeholder={files ? "Найти файл…" : "Найти курс…"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              className="icon"
              aria-label="Очистить поиск"
              onClick={() => setQuery("")}
            >
              <X />
            </button>
          )}
        </div>
      )}
      {!data ? (
        <State error={error} retry={reload} />
      ) : (files ? materials.length : courses.length) === 0 ? (
        <Empty
          title={
            q
              ? "Ничего не найдено"
              : files
                ? "Пока нет материалов"
                : "Пока нет курсов"
          }
        >
          {q ? (
            <button className="text-link" onClick={() => setQuery("")}>
              Сбросить поиск
            </button>
          ) : (
            <span>
              {user?.role === "teacher"
                ? files
                  ? "Загрузите первый файл, чтобы поделиться им по ссылке."
                  : "Создайте курс, чтобы собрать файлы вместе."
                : "Здесь появятся материалы, которые опубликует преподаватель."}
            </span>
          )}
        </Empty>
      ) : (
        <div className="file-table">
          {files
            ? materials.map((m) => <FileRow m={m} key={m.id} />)
            : courses.map((c) => (
                <Link
                  key={c.id}
                  className="course-row"
                  href={"/courses/" + c.id}
                >
                  <span className="file-icon">
                    <FolderClosed />
                  </span>
                  <span className="file-text">
                    <strong>{c.title}</strong>
                    <small>
                      {plural(c.material_count, "файл", "файла", "файлов")} ·{" "}
                      {c.author}
                    </small>
                  </span>
                  <ChevronRight />
                </Link>
              ))}
        </div>
      )}
      {editing &&
        (files ? (
          <MaterialEditor
            destination={data?.courses.find(
              (c) => c.owner_id === user?.id && c.upload_folder,
            )}
            done={reload}
            onClose={() => setEditing(false)}
          />
        ) : (
          <CourseEditor onClose={() => setEditing(false)} />
        ))}
    </section>
  );
}
