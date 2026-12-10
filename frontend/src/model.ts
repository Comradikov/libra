export type User = {
  id: number;
  name: string;
  email: string;
  role: "student" | "teacher";
};
export type Course = {
  id: number;
  owner_id: number;
  title: string;
  description: string;
  upload_folder: boolean;
  kind: "course" | "collection";
  public: boolean;
  author: string;
  material_count: number;
  section_count: number;
  enrolled: boolean;
};
export type Material = {
  id: number;
  name: string;
  ext: string;
  size: number;
  visible: boolean;
  course_id: number;
  course_title: string;
  owner_id: number;
  unit_id: number | null;
  created_at: string;
};
export type Unit = { id: number; parent_id: number | null; title: string };
export type Detail = {
  course: Course;
  units: Unit[];
  materials: Material[];
  owner: boolean;
};
export type Library = { courses: Course[]; materials: Material[] };
export type Share = {
  token: string;
  scope: "open" | "members";
  course_id: number;
  material_id: number | null;
};
export type Formats = {
  extensions: string[];
  inline: string[];
  max_mb: number;
};
export function plural(n: number, one: string, few: string, many: string) {
  const end = n % 10,
    teen = n % 100;
  return (
    n +
    " " +
    (teen >= 11 && teen <= 14
      ? many
      : end === 1
        ? one
        : end >= 2 && end <= 4
          ? few
          : many)
  );
}
export const size = (bytes: number) =>
  bytes >= 1048576
    ? (bytes / 1048576).toLocaleString("ru", { maximumFractionDigits: 1 }) +
      " МБ"
    : Math.max(1, Math.round(bytes / 1024)) + " КБ";
export const materialUrl = (m: Material, token = "") =>
  "/materials/" + m.id + (token ? "?share=" + encodeURIComponent(token) : "");
export const fileUrl = (id: number, token = "", download = false) =>
  "/api/materials/" +
  id +
  "/file?" +
  new URLSearchParams({
    ...(token ? { share: token } : {}),
    download: String(download),
  });

export type LibraryKey = {
  id: number;
  label: string;
  student_id: number | null;
  status: "ready" | "active" | "revoked" | "expired";
  redeem_until: string;
  access_until: string | null;
};
