import postgres from "postgres";

type ScreenAccessAudit = {
  auditId: number;
  action: string;
  actorEmail: string;
  actorRole: string;
};

type SeededUserState = {
  userId: number;
  isActive: boolean;
};

async function withDatabase<T>(
  query: (client: ReturnType<typeof postgres>) => Promise<T>,
): Promise<T> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for E2E database checks.");
  }

  const client = postgres(connectionString, {
    prepare: false,
    connect_timeout: 10,
    idle_timeout: 5,
    max: 1,
  });

  try {
    return await query(client);
  } finally {
    await client.end();
  }
}

export async function getLatestAuditId(): Promise<number> {
  return withDatabase(async (client) => {
    const [row] = await client`
      SELECT COALESCE(MAX(audit_id), 0)::integer AS "auditId"
      FROM audit_log
    `;
    return Number(row.auditId);
  });
}

export async function listScreenAccessAuditsSince(
  auditId: number,
  actorEmail: string,
): Promise<ScreenAccessAudit[]> {
  return withDatabase(async (client) => {
    const rows = await client`
      SELECT
        a.audit_id AS "auditId",
        a.action,
        u.email AS "actorEmail",
        r.role_name AS "actorRole"
      FROM audit_log a
      JOIN users u ON u.user_id = a.actor_user_id
      JOIN roles r ON r.role_id = u.role_id
      WHERE a.audit_id > ${auditId}
        AND u.email = ${actorEmail}
        AND a.action LIKE 'blocked:open-screen:%'
      ORDER BY a.audit_id
    `;

    return rows.map((row) => ({
      auditId: Number(row.auditId),
      action: String(row.action),
      actorEmail: String(row.actorEmail),
      actorRole: String(row.actorRole),
    }));
  });
}

export async function getSeededUserState(email: string): Promise<SeededUserState> {
  return withDatabase(async (client) => {
    const [row] = await client`
      SELECT user_id AS "userId", is_active AS "isActive"
      FROM users
      WHERE email = ${email}
    `;

    if (!row) {
      throw new Error(`No seeded application user exists for ${email}.`);
    }

    return { userId: Number(row.userId), isActive: Boolean(row.isActive) };
  });
}

export async function setSeededUserActive(email: string, isActive: boolean): Promise<void> {
  await withDatabase(async (client) => {
    const rows = await client`
      UPDATE users
      SET is_active = ${isActive}
      WHERE email = ${email}
      RETURNING user_id
    `;

    if (rows.length !== 1) {
      throw new Error(`Expected one seeded application user for ${email}; updated ${rows.length}.`);
    }
  });
}

export async function findRequisitionIdForPurpose(
  email: string,
  purpose: string,
): Promise<number | null> {
  return withDatabase(async (client) => {
    const [row] = await client`
      SELECT r.requisition_id AS "requisitionId"
      FROM requisitions r
      JOIN users u ON u.user_id = r.submitted_by
      WHERE u.email = ${email}
        AND r.purpose = ${purpose}
      ORDER BY r.requisition_id DESC
      LIMIT 1
    `;

    return row ? Number(row.requisitionId) : null;
  });
}

export async function requisitionExistsForUser(
  email: string,
  requisitionId: number,
): Promise<boolean> {
  return withDatabase(async (client) => {
    const [row] = await client`
      SELECT EXISTS (
        SELECT 1
        FROM requisitions r
        JOIN users u ON u.user_id = r.submitted_by
        WHERE u.email = ${email}
          AND r.requisition_id = ${requisitionId}
      ) AS "recordExists"
    `;

    return Boolean(row.recordExists);
  });
}
