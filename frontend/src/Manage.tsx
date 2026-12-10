import { useState } from "react";
import { Check, Copy as CopyIcon, Link2, Trash2, Upload } from "lucide-react";
import {
  api,
  Empty,
  Form,
  go,
  Modal,
  State,
  useApp,
  useResource,
  val,
} from "./core";
import type {
  Course,
  Detail,
  Formats,
  LibraryKey,
  Material,
  Share,
  Unit,
  User,
} from "./model";

type Close = { onClose: () => void };
type Finish = Close & { done: () => void };
export function CourseEditor({
  course,
  onClose,
  done,
  onDelete,
}: { course?: Course; done?: () => void; onDelete?: () => void } & Close) {
  return (
    <Modal
      title={course ? "Настройки курса" : "Создать курс"}
      onClose={onClose}
    >
      <Form
        button={course ? "Сохранить" : "Создать"}
        submit={async (f) => {
          const data = {
            title: val(f, "title"),
            description: val(f, "description"),
            public: f.has("public"),
            kind: val(f, "kind"),
          };
          if (course) {
            await api("/courses/" + course.id, "PUT", data);
            done?.();
          } else {
            const r = await api<{ id: number }>("/courses", "POST", data);
            go("/courses/" + r.id);
          }
          onClose();
        }}
      >
        <label>
          Название
          <input
            name="title"
            required
            maxLength={150}
            defaultValue={course?.title}
            placeholder="Название курса"
          />
        </label>
        <details className="course-options" open={course ? true : undefined}>
          <summary>Настройки курса</summary>
          <label>
            Тип
            <select name="kind" defaultValue={course?.kind ?? "course"}>
              <option value="course">Курс</option>
              <option value="collection">Подборка</option>
            </select>
          </label>
          <label>
            Описание
            <textarea
              name="description"
              rows={3}
              maxLength={2000}
              defaultValue={course?.description}
            />
          </label>
          <label className="checkline">
            <input
              type="checkbox"
              name="public"
              defaultChecked={course?.public}
            />
            Опубликовать для учеников с ключом
          </label>
          <small>
            Закрытый курс доступен преподавателю, добавленным ученикам и по
            действующей открытой ссылке.
          </small>
        </details>
      </Form>
      {onDelete && (
        <button className="delete-course" onClick={onDelete}>
          <Trash2 />
          Удалить курс
        </button>
      )}
    </Modal>
  );
}
export function Confirm({
  title,
  description,
  submit,
  onClose,
}: {
  title: string;
  description: string;
  submit: () => Promise<unknown>;
} & Close) {
  return (
    <Modal title={title} onClose={onClose}>
      <Form
        button="Подтвердить"
        danger
        submit={async () => {
          await submit();
          onClose();
        }}
      >
        <p>{description}</p>
      </Form>
    </Modal>
  );
}
export function UnitEditor({
  cid,
  parent,
  unit,
  done,
  onClose,
}: { cid: number; parent?: number; unit?: Unit } & Finish) {
  return (
    <Modal
      title={unit ? "Переименовать" : parent ? "Новая тема" : "Новый раздел"}
      onClose={onClose}
    >
      <Form
        button="Сохранить"
        submit={async (f) => {
          await api(
            "/courses/" + cid + "/units" + (unit ? "/" + unit.id : ""),
            unit ? "PUT" : "POST",
            { title: val(f, "title"), parent_id: parent ?? null },
          );
          done();
          onClose();
        }}
      >
        <label>
          Название
          <input
            name="title"
            defaultValue={unit?.title}
            required
            maxLength={150}
            autoFocus
          />
        </label>
      </Form>
    </Modal>
  );
}
function UnitSelect({
  units,
  initial,
}: {
  units: Unit[];
  initial: number | null;
}) {
  const name = (u: Unit) =>
    u.parent_id
      ? units.find((p) => p.id === u.parent_id)?.title + " / " + u.title
      : u.title;
  return (
    <label>
      Расположение
      <select name="unit" defaultValue={initial ?? ""}>
        <option value="">Общие материалы</option>
        {units.map((u) => (
          <option value={u.id} key={u.id}>
            {name(u)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function MaterialEditor({
  detail,
  destination,
  material,
  unitId,
  done,
  onClose,
}: {
  detail?: Detail;
  destination?: Course;
  material?: Material;
  unitId?: number | null;
} & Finish) {
  const formats = useResource<Formats>("/formats"),
    [filename, setFilename] = useState("");
  return (
    <Modal
      title={material ? "Редактировать материал" : "Загрузить материал"}
      onClose={onClose}
    >
      {!formats.data ? (
        <State error={formats.error} retry={formats.reload} />
      ) : (
        <Form
          button={material ? "Сохранить" : "Загрузить"}
          submit={async (f) => {
            const uid = val(f, "unit") ? Number(val(f, "unit")) : null;
            if (material)
              await api("/materials/" + material.id, "PUT", {
                name: val(f, "name"),
                unit_id: uid,
                visible: f.has("visible"),
              });
            else {
              const file = f.get("file") as File;
              if (file.size > formats.data!.max_mb * 1048576)
                throw new Error("Превышен допустимый размер файла");
              const body = new FormData();
              body.set("file", file);
              if (uid) body.set("unit_id", String(uid));
              body.set("visible", String(f.has("visible")));
              const result = await api<{ id: number }>(
                detail
                  ? "/courses/" + detail.course.id + "/materials"
                  : "/materials",
                "POST",
                body,
              );
              if (!detail) go("/materials/" + result.id);
            }
            done();
            onClose();
          }}
        >
          {material ? (
            <label>
              Название без расширения
              <input
                name="name"
                required
                maxLength={150}
                defaultValue={material.name}
              />
            </label>
          ) : (
            <label className="file-pick">
              <Upload />
              <strong>{filename || "Выберите файл"}</strong>
              <small>
                До {formats.data.max_mb} МБ ·{" "}
                {formats.data.extensions.join(", ").toUpperCase()}
              </small>
              <input
                type="file"
                name="file"
                required
                accept={formats.data.extensions.map((x) => "." + x).join(",")}
                onChange={(e) => setFilename(e.target.files?.[0]?.name ?? "")}
              />
            </label>
          )}
          {!detail && (
            <small>
              Файл попадёт в подборку «{destination?.title ?? "Мои файлы"}».{" "}
              {destination?.public === false
                ? "Действуют настройки закрытой подборки."
                : "Его увидят ученики с ключом библиотеки."}
            </small>
          )}
          {detail && detail.units.length > 0 && (
            <UnitSelect
              units={detail.units}
              initial={material ? material.unit_id : (unitId ?? null)}
            />
          )}
          {detail && (
            <label className="checkline">
              <input
                type="checkbox"
                name="visible"
                defaultChecked={material ? material.visible : true}
              />
              Доступен ученикам
            </label>
          )}
        </Form>
      )}
    </Modal>
  );
}
export function Copy({
  value,
  label = "Копировать ссылку",
}: {
  value: string;
  label?: string;
}) {
  const [copied, set] = useState(false),
    [fallback, setFallback] = useState(false);
  return (
    <>
      <button
        className="icon"
        title={label}
        aria-label={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set(true);
            setTimeout(() => set(false), 1600);
          } catch {
            setFallback(true);
          }
        }}
      >
        {copied ? <Check /> : <CopyIcon />}
      </button>
      {fallback && (
        <input
          aria-label={label}
          value={value}
          readOnly
          onFocus={(e) => e.target.select()}
          autoFocus
        />
      )}
    </>
  );
}
export function ShareFile({
  material,
  onClose,
}: { material: Material } & Close) {
  const path = "/courses/" + material.course_id + "/links";
  const { data, error, reload } = useResource<Share[]>(path);
  const link = data?.find(
    (item) => item.material_id === material.id && item.scope === "open",
  );
  const url = link ? location.origin + "/s/" + link.token : "";
  return (
    <Modal title="Поделиться файлом" onClose={onClose}>
      {!data ? (
        <State error={error} retry={reload} />
      ) : link ? (
        <>
          <div className="share-field">
            <input
              aria-label="Ссылка на файл"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <Copy value={url} />
          </div>
          <small>Получателю нужен активированный ключ библиотеки.</small>
        </>
      ) : (
        <Form
          button="Создать ссылку"
          submit={async () => {
            await api(path, "POST", {
              material_id: material.id,
              scope: "open",
            });
            reload();
          }}
        >
          <p>
            По ссылке ученик с активированным ключом сможет открыть «
            {material.name}».
          </p>
        </Form>
      )}
    </Modal>
  );
}
export function LinksPanel({ detail, mid }: { detail: Detail; mid?: number }) {
  const cid = detail.course.id,
    { data, error, reload } = useResource<Share[]>(
      "/courses/" + cid + "/links",
    ),
    [remove, setRemove] = useState<Share>(),
    { notify } = useApp();
  return (
    <section className="management">
      <h2>Ссылки доступа</h2>
      <Form
        button="Создать ссылку"
        submit={async (f) => {
          await api("/courses/" + cid + "/links", "POST", {
            scope: val(f, "scope"),
            material_id: val(f, "material") ? Number(val(f, "material")) : null,
          });
          reload();
          notify("Ссылка создана");
        }}
      >
        <div className="form-pair">
          <label>
            Что открыть
            <select name="material" defaultValue={mid ?? ""}>
              <option value="">Весь курс</option>
              {detail.materials
                .filter((m) => m.visible)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Доступ
            <select name="scope">
              <option value="open">Ученикам с ключом и ссылкой</option>
              <option value="members">Только ученикам курса</option>
            </select>
          </label>
        </div>
      </Form>
      {!data ? (
        <State error={error} retry={reload} />
      ) : !data.length ? (
        <Empty title="Активных ссылок пока нет" />
      ) : (
        <div className="manage-list">
          {data.map((s) => (
            <div className="manage-row" key={s.token}>
              <Link2 />
              <div className="grow">
                <strong>
                  {s.material_id
                    ? detail.materials.find((m) => m.id === s.material_id)?.name
                    : "Весь курс"}
                </strong>
                <small>
                  {s.scope === "open"
                    ? "Ученикам с ключом и ссылкой"
                    : "Только ученикам курса"}
                </small>
                <a
                  className="share-url"
                  href={"/s/" + s.token}
                  target="_blank"
                  rel="noreferrer"
                >
                  {location.origin}/s/{s.token}
                </a>
              </div>
              <Copy value={location.origin + "/s/" + s.token} />
              <button
                className="icon"
                onClick={() => setRemove(s)}
                title="Отозвать ссылку"
                aria-label="Отозвать ссылку"
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      )}
      {remove && (
        <Confirm
          title="Отозвать ссылку?"
          description="Ссылка перестанет действовать. У присоединившихся учеников сохранится доступ через кабинет."
          onClose={() => setRemove(undefined)}
          submit={async () => {
            await api("/courses/" + cid + "/links/" + remove.token, "DELETE");
            reload();
          }}
        />
      )}
    </section>
  );
}
export function Students({ cid }: { cid: number }) {
  const { data, error, reload } = useResource<User[]>(
      "/courses/" + cid + "/members",
    ),
    [remove, setRemove] = useState<User>();
  const keys = useResource<LibraryKey[]>("/keys");
  const available =
    keys.data?.filter(
      (k) => k.status === "active" && !data?.some((u) => u.id === k.student_id),
    ) ?? [];
  return (
    <section className="management">
      <h2>Ученики курса</h2>
      {!keys.data ? (
        <State error={keys.error} retry={keys.reload} />
      ) : available.length > 0 ? (
        <Form
          button="Добавить ученика"
          submit={async (f) => {
            await api("/courses/" + cid + "/members", "POST", {
              student_id: Number(val(f, "student")),
            });
            reload();
          }}
        >
          <label>
            Ученик
            <select name="student">
              {available.map((k) => (
                <option key={k.id} value={k.student_id!}>
                  {k.label || "Ученик №" + k.id}
                </option>
              ))}
            </select>
          </label>
        </Form>
      ) : (
        <p className="muted">
          Здесь можно добавить ученика после активации его ключа.
        </p>
      )}

      {!data ? (
        <State error={error} retry={reload} />
      ) : !data.length ? (
        <Empty title="В курсе пока нет учеников" />
      ) : (
        <div className="manage-list">
          {data.map((u) => (
            <div className="manage-row" key={u.id}>
              <span className="avatar">{u.name[0]}</span>
              <div className="grow">
                <strong>{u.name}</strong>
              </div>
              <button
                className="icon"
                aria-label={"Исключить " + u.name}
                onClick={() => setRemove(u)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      )}
      {remove && (
        <Confirm
          title="Исключить ученика?"
          description={remove.name + " потеряет доступ через личный кабинет."}
          onClose={() => setRemove(undefined)}
          submit={async () => {
            await api("/courses/" + cid + "/members/" + remove.id, "DELETE");
            reload();
          }}
        />
      )}
    </section>
  );
}
