import initialSchema from "../migrations/0001_initial.sql";

const statements = initialSchema.split(";").map((sql) => sql.trim()).filter(Boolean);

export async function withInitialSchema(db, query) {
  if (!db) throw new Error("The DB binding is missing from the Worker");

  try {
    return await query();
  } catch (error) {
    const detail = [error.message, error.cause?.message].join(" ");
    if (!/no such table:\s*(?:\w+\.)?(?:penalty_snapshots|monthly_imports)\b/i.test(detail)) {
      throw error;
    }
    await db.batch(statements.map((sql) => db.prepare(sql)));
    return query();
  }
}
