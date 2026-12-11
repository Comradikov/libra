import { useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Download,
  File,
  Folder,
  FolderOpen,
  Globe2,
  Link2,
  LockKeyhole,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import {
  api,
  Empty,
  FileRow,
  Form,
  go,
  Link,
  Modal,
  State,
  useApp,
  useResource,
} from "./core";
import {
  Confirm,
  CourseEditor,
  ShareFile,
  LinksPanel,
  MaterialEditor,
  Students,
  UnitEditor,
} from "./Manage";
import type { Detail, Formats, Material, Share, Unit } from "./model";
import { fileUrl, plural, size } from "./model";
import { TeacherCover } from "./TeacherTheme";

export function CoursePage({
  cid,
  token = "",
}: {
  cid: number;
  token?: string;
}) {
  const { user, notify } = useApp();
  const {
    data: d,
    error,
    reload,
  } = useResource<Detail>(
    "/courses/" + cid + (token ? "?share=" + encodeURIComponent(token) : ""),
    user?.id,
  );
  const [active, setActive] = useState<"content" | "links" | "members">(
      "content",
    ),
    [unit, setUnit] = useState<number | null | "all">("all");
  const [editor, setEditor] = useState<
    | "course"
    | "unit"
    | "upload"
    | "delete-course"
    | "delete-unit"
    | "delete-file"
    | "join"
    | null
  >(null);
  const [file, setFile] = useState<Material>(),
    [editingUnit, setEditingUnit] = useState<Unit>(),
    [parent, setParent] = useState<number>();
  if (!d) return <State error={error} retry={reload} />;
  const c = d.course,
    selected = d.units.find((u) => u.id === unit),
    children = d.units.filter((u) => u.parent_id === unit);
  const displayed = d.materials.filter(
    (m) =>
      unit === "all" ||
      m.unit_id === unit ||
      (selected &&
        !selected.parent_id &&
        children.some((u) => u.id === m.unit_id)),
  );
  function newUnit(p?: number) {
    setParent(p);
    setEditingUnit(undefined);
    setEditor("unit");
  }
  function upload(m?: Material) {
    setFile(m);
    setEditor("upload");
  }
  function close() {
    setEditor(null);
  }
  const Heading = user?.role === "teacher" ? TeacherCover : "header";
  return (
    <div className="standalone detail-page">
      <Link href={d.owner || c.enrolled ? "/my" : "/courses"} className="back">
        <ArrowLeft />
        {d.owner || c.enrolled ? "Мои курсы" : "Курсы"}
      </Link>
      <Heading className="course-header">
        <div>
          <h1>{c.title}</h1>
          {c.description && <p>{c.description}</p>}
          <div className="detail-meta">
            <span>
              <BookOpen />
              {c.author}
            </span>
            <span>
              {c.public ? <Globe2 /> : <LockKeyhole />}
              {c.public ? "В библиотеке по ключу" : "Закрытый курс"}
            </span>
          </div>
        </div>
      </Heading>
      <div className="course-tabs">
        <div className="tabgroup">
          <button
            className={active === "content" ? "on" : ""}
            onClick={() => setActive("content")}
          >
            <BookOpen />
            Материалы
          </button>
          {d.owner && (
            <>
              <button
                className={active === "links" ? "on" : ""}
                onClick={() => setActive("links")}
              >
                <Link2 />
                Ссылки
              </button>
              <button
                className={active === "members" ? "on" : ""}
                onClick={() => setActive("members")}
              >
                <Users />
                Ученики
              </button>
            </>
          )}
        </div>
        {d.owner ? (
          <button className="btn" onClick={() => setEditor("course")}>
            <Settings2 />
            Настройки
          </button>
        ) : !c.enrolled && user?.role !== "teacher" ? (
          <button className="btn primary" onClick={() => setEditor("join")}>
            <Plus />
            Присоединиться
          </button>
        ) : c.enrolled ? (
          <span className="muted small">Вы в курсе</span>
        ) : null}
      </div>
      {active === "links" && d.owner ? (
        <LinksPanel detail={d} />
      ) : active === "members" && d.owner ? (
        <Students cid={cid} />
      ) : (
        <div className={d.units.length ? "course-content" : "flat-course"}>
          {d.units.length > 0 && (
            <aside>
              <div className="aside-heading">Содержание</div>
              <button
                className={"unit " + (unit === "all" ? "on" : "")}
                onClick={() => setUnit("all")}
              >
                <BookOpen />
                Все материалы
              </button>
              {d.units
                .filter((u) => u.parent_id === null)
                .map((section) => (
                  <div key={section.id}>
                    <button
                      className={"unit " + (section.id === unit ? "on" : "")}
                      onClick={() => setUnit(section.id)}
                    >
                      <Folder />
                      {section.title}
                    </button>
                    {d.units
                      .filter((t) => t.parent_id === section.id)
                      .map((t) => (
                        <button
                          key={t.id}
                          className={"unit sub " + (unit === t.id ? "on" : "")}
                          onClick={() => setUnit(t.id)}
                        >
                          <ChevronRight />
                          {t.title}
                        </button>
                      ))}
                  </div>
                ))}
              {(d.materials.some((m) => m.unit_id === null) || d.owner) && (
                <button
                  className={"unit " + (unit === null ? "on" : "")}
                  onClick={() => setUnit(null)}
                >
                  <FolderOpen />
                  Общие материалы
                </button>
              )}
              {d.owner && (
                <button className="unit add" onClick={() => newUnit()}>
                  <Plus />
                  Добавить раздел
                </button>
              )}
            </aside>
          )}
          <section className="unit-materials">
            <div className="section-heading">
              <div>
                <h2>
                  {selected?.title ??
                    (unit === null ? "Общие материалы" : "Все материалы")}
                </h2>
                <span className="muted small">
                  {plural(displayed.length, "файл", "файла", "файлов")}
                </span>
              </div>
              {d.owner && (
                <button className="btn primary" onClick={() => upload()}>
                  <Upload />
                  Загрузить
                </button>
              )}
            </div>
            {d.owner && !d.units.length && (
              <div className="unit-tools">
                <button onClick={() => newUnit()}>
                  <Plus />
                  Добавить раздел
                </button>
              </div>
            )}
            {selected && d.owner && (
              <div className="unit-tools">
                {!selected.parent_id && (
                  <button onClick={() => newUnit(selected.id)}>
                    <Plus />
                    Тема
                  </button>
                )}
                <button
                  onClick={() => {
                    setEditingUnit(selected);
                    setEditor("unit");
                  }}
                >
                  <Pencil />
                  Переименовать
                </button>
                <button onClick={() => setEditor("delete-unit")}>
                  <Trash2 />
                  Удалить
                </button>
              </div>
            )}
            {displayed.length ? (
              <div className="file-table">
                {displayed.map((m) => (
                  <FileRow
                    key={m.id}
                    m={m}
                    token={token}
                    controls={
                      d.owner && (
                        <>
                          <button
                            className="icon"
                            aria-label={"Редактировать " + m.name}
                            onClick={() => upload(m)}
                          >
                            <Pencil />
                          </button>
                          <button
                            className="icon"
                            aria-label={"Удалить " + m.name}
                            onClick={() => {
                              setFile(m);
                              setEditor("delete-file");
                            }}
                          >
                            <Trash2 />
                          </button>
                        </>
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <Empty title="Материалов пока нет">
                {d.owner && <span>Загрузите учебный файл в этот раздел.</span>}
              </Empty>
            )}
          </section>
        </div>
      )}
      {editor === "unit" && (
        <UnitEditor
          cid={cid}
          parent={parent}
          unit={editingUnit}
          onClose={close}
          done={reload}
        />
      )}
      {editor === "upload" && (
        <MaterialEditor
          detail={d}
          unitId={typeof unit === "number" ? unit : null}
          material={file}
          onClose={close}
          done={reload}
        />
      )}
      {editor === "course" && (
        <>
          <CourseEditor
            course={c}
            onClose={close}
            done={reload}
            onDelete={() => setEditor("delete-course")}
          />
        </>
      )}
      {editor === "delete-course" && (
        <Confirm
          title="Удалить курс?"
          description="Курс, его файлы, ссылки и список учеников будут удалены."
          onClose={close}
          submit={async () => {
            await api("/courses/" + cid, "DELETE");
            go("/my");
          }}
        />
      )}
      {editor === "delete-unit" && selected && (
        <Confirm
          title="Удалить раздел или тему?"
          description="Вложенные темы будут удалены. Файлы переместятся в общие материалы курса."
          onClose={close}
          submit={async () => {
            await api("/courses/" + cid + "/units/" + selected.id, "DELETE");
            setUnit("all");
            reload();
          }}
        />
      )}
      {editor === "delete-file" && file && (
        <Confirm
          title="Удалить материал?"
          description={file.name + " и ссылки на этот файл будут удалены."}
          onClose={close}
          submit={async () => {
            await api("/materials/" + file.id, "DELETE");
            reload();
          }}
        />
      )}
      {editor === "join" && (
        <Modal title="Присоединиться к курсу" onClose={close}>
          <Form
            button="Присоединиться"
            submit={async () => {
              await api(
                "/courses/" +
                  cid +
                  "/join" +
                  (token ? "?share=" + encodeURIComponent(token) : ""),
                "POST",
              );
              close();
              reload();
              notify("Курс добавлен в личный кабинет");
            }}
          >
            <p>{c.title}</p>
          </Form>
        </Modal>
      )}
    </div>
  );
}
export function MaterialPage({
  mid,
  token = "",
}: {
  mid: number;
  token?: string;
}) {
  const { user } = useApp(),
    {
      data: m,
      error,
      reload,
    } = useResource<Material>(
      "/materials/" +
        mid +
        (token ? "?share=" + encodeURIComponent(token) : ""),
      user?.id,
    );
  const formats = useResource<Formats>("/formats");
  const [sharing, setSharing] = useState(false);
  if (!m) return <State error={error} retry={reload} />;
  const url = fileUrl(mid, token),
    isImage = ["png", "jpg", "jpeg", "gif", "webp"].includes(m.ext);
  return (
    <div className="standalone">
      <Link href={token ? "/" : "/courses/" + m.course_id} className="back">
        <ArrowLeft />
        {token ? "Библиотека" : m.course_title}
      </Link>
      <div className="section-heading preview-heading">
        <div>
          <span className="kind">{m.ext.toUpperCase()}</span>
          <h1>{m.name}</h1>
          <p className="muted">
            {m.course_title} · {size(m.size)}
          </p>
        </div>
        <div className="heading-actions">
          {m.visible && user?.id === m.owner_id && (
            <button className="btn" onClick={() => setSharing(true)}>
              <Link2 />
              Поделиться
            </button>
          )}
          <a className="btn primary" href={fileUrl(mid, token, true)}>
            <Download />
            Скачать
          </a>
        </div>
        {sharing && (
          <ShareFile material={m} onClose={() => setSharing(false)} />
        )}
      </div>
      <div className="preview">
        {!formats.data ? (
          <State error={formats.error} retry={formats.reload} />
        ) : isImage ? (
          <img src={url} alt={m.name} />
        ) : formats.data.inline.includes(m.ext) ? (
          <iframe title={m.name} src={url} />
        ) : (
          <div className="state">
            <File />
            <strong>
              Этот файл открывается в приложении для {m.ext.toUpperCase()}
            </strong>
            <a className="btn" href={fileUrl(mid, token, true)}>
              <Download />
              Скачать файл
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
export function SharedPage({ token }: { token: string }) {
  const { user } = useApp(),
    r = useResource<Share>("/shares/" + encodeURIComponent(token), user?.id);
  if (!r.data) return <State error={r.error} retry={r.reload} />;
  return r.data.material_id ? (
    <MaterialPage mid={r.data.material_id} token={token} />
  ) : (
    <CoursePage cid={r.data.course_id} token={token} />
  );
}
