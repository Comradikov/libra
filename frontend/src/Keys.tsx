import { useState } from "react";
import { KeyRound, Ban } from "lucide-react";
import { api, Empty, Form, State, useResource, val } from "./core";
import { Confirm, Copy } from "./Manage";
import type { LibraryKey } from "./model";
import { plural } from "./model";
import { TeacherCover } from "./TeacherTheme";

const statusText = {
  ready: "Ожидает активации",
  active: "Доступ открыт",
  expired: "Истёк",
  revoked: "Отозван",
};
const dateText = (value: string) =>
  new Date(value).toLocaleString("ru", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function Keys() {
  const { data, error, reload } = useResource<LibraryKey[]>("/keys");
  const [issued, setIssued] = useState<{
    code: string;
    redeem_until: string;
  } | null>(null);
  const [removing, setRemoving] = useState<LibraryKey | null>(null);
  return (
    <section className="library-workspace key-workspace">
      <TeacherCover>
        <h1>Ключи доступа</h1>
        {data && (
          <p className="cover-meta">
            {plural(
              data.length,
              "выданный ключ",
              "выданных ключа",
              "выданных ключей",
            )}
          </p>
        )}
      </TeacherCover>
      <div className="key-create">
        <Form
          button="Создать ключ"
          submit={async (f) => {
            const result = await api<{ code: string; redeem_until: string }>(
              "/keys",
              "POST",
              { label: val(f, "label") },
            );
            setIssued(result);
            reload();
          }}
        >
          <label>
            Для кого
            <input
              name="label"
              maxLength={80}
              placeholder="Имя ученика, необязательно"
            />
          </label>
        </Form>
        {issued ? (
          <div className="issued-key" role="status">
            <div>
              <span>Ключ для ученика</span>
              <strong>{issued.code}</strong>
            </div>
            <Copy value={issued.code} label="Копировать ключ" />
            <small>
              Скопируйте сейчас. Активировать до {dateText(issued.redeem_until)}
              .
            </small>
          </div>
        ) : (
          <small>
            Один ключ на ученика. На активацию даются сутки, доступ действует 14
            дней.
          </small>
        )}
      </div>
      {!data ? (
        <State error={error} retry={reload} />
      ) : data.length === 0 ? (
        <Empty title="Вы ещё не выдавали ключи" />
      ) : (
        <div className="manage-list">
          {data.map((k) => (
            <div className="manage-row" key={k.id}>
              <KeyRound />
              <div className="grow">
                <strong>{k.label || "Ученик №" + k.id}</strong>
                <small>
                  {statusText[k.status]}
                  {k.status === "ready"
                    ? " · до " + dateText(k.redeem_until)
                    : k.status === "active" && k.access_until
                      ? " · до " + dateText(k.access_until)
                      : ""}
                </small>
              </div>
              {(k.status === "active" || k.status === "ready") && (
                <button className="btn" onClick={() => setRemoving(k)}>
                  <Ban />
                  Отозвать
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {removing && (
        <Confirm
          title="Отозвать доступ?"
          description="Ключ и связанная с ним сессия ученика перестанут действовать."
          onClose={() => setRemoving(null)}
          submit={async () => {
            await api("/keys/" + removing.id, "DELETE");
            setIssued(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
