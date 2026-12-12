import { getDb } from "../queries/connection";
import { auditLog } from "@db/schema";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export async function audit(
  userName: string,
  action: string,
  entity: string,
  entityId: number | null,
  details: string,
) {
  await getDb()
    .insert(auditLog)
    .values({ userName, action, entity, entityId: entityId ?? undefined, details });
}

export function startOfDay(d: Date = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function startOfMonth(d: Date = new Date()) {
  const x = new Date(d);
  x.setDate(1);
  x.setHours(0, 0, 0, 0);
  return x;
}
