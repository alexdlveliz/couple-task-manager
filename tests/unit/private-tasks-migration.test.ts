import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

it("upgrades shared tasks and enforces private ownership and revision backfill", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const migration of [
      "0001_shared_board",
      "0002_partner_revision",
      "0003_task_notifications",
    ]) {
      db.exec(readFileSync(`migrations/${migration}.sql`, "utf8"));
    }
    db.exec("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)");
    db.exec(
      "INSERT INTO tasks VALUES ('shared','Tarea','a','todo',NULL,'2025','2025')",
    );
    db.exec("UPDATE board_metadata SET revision=42");
    db.exec(readFileSync("migrations/0004_private_tasks.sql", "utf8"));
    expect(
      db
        .prepare("SELECT visibility, creator_uid FROM tasks WHERE id='shared'")
        .get(),
    ).toMatchObject({ visibility: "shared", creator_uid: null });
    expect(
      db
        .prepare(
          "SELECT revision, slot_1_revision, slot_2_revision FROM board_metadata",
        )
        .get(),
    ).toMatchObject({ revision: 42, slot_1_revision: 42, slot_2_revision: 42 });
    expect(() => {
      db.exec(
        "INSERT INTO tasks (id,title,assignee_uid,status,created_at,updated_at,visibility,creator_uid) VALUES ('bad','Tarea','b','todo','2025','2025','private','a')",
      );
    }).toThrow();
    db.exec(
      "INSERT INTO tasks (id,title,assignee_uid,status,created_at,updated_at,visibility,creator_uid) VALUES ('private','Tarea','a','todo','2025','2025','private','a')",
    );
    expect(() => {
      db.exec("UPDATE tasks SET visibility='shared' WHERE id='private'");
    }).toThrow();
    expect(() => {
      db.exec("UPDATE tasks SET assignee_uid='b' WHERE id='private'");
    }).toThrow();
    db.exec("UPDATE partners SET display_name='Ana nueva' WHERE slot=1");
    expect(
      db
        .prepare(
          "SELECT revision, slot_1_revision, slot_2_revision FROM board_metadata",
        )
        .get(),
    ).toMatchObject({ revision: 43, slot_1_revision: 43, slot_2_revision: 43 });
  } finally {
    db.close();
  }
});

it.each(["shared", "private", "overflow", "canonical"])(
  "upgrades %s status fixtures without rewriting related data",
  (scenario) => {
    const db = new DatabaseSync(":memory:");
    try {
      for (const migration of [
        "0001_shared_board",
        "0002_partner_revision",
        "0003_task_notifications",
        "0004_private_tasks",
        "0005_mutation_guard",
        "0006_bucket_list",
      ]) {
        db.exec(readFileSync(`migrations/${migration}.sql`, "utf8"));
      }
      db.exec(`
        INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1);
        INSERT INTO tasks VALUES
          ('private','Privada','a','${scenario === "canonical" ? "todo" : "blocked"}','2026-01-01T00:00:00Z','created','updated','private','a'),
          ('shared','Compartida','b','${scenario === "shared" ? "in_progress" : "completed"}',NULL,'created','updated','shared',NULL);
        INSERT INTO notification_deadlines VALUES ('private','cycle','2026-01-01T00:00:00Z');
        INSERT INTO notification_overdue_dedup VALUES ('private','cycle','a');
        INSERT INTO notification_events (id,task_id,type,recipient_uid,cycle_id,payload,created_at)
          VALUES ('event','private','overdue','a','cycle','{}','created');
        UPDATE board_metadata SET revision=8, slot_1_revision=4, slot_2_revision=6;
      `);
      if (scenario === "overflow") {
        db.exec("UPDATE board_metadata SET slot_1_revision=9007199254740991");
      }
      const metadata = () => db.prepare("SELECT * FROM board_metadata").get();
      const tasks = () => db.prepare("SELECT * FROM tasks ORDER BY id").all();
      const notices = () => [
        db.prepare("SELECT * FROM notification_deadlines").all(),
        db.prepare("SELECT * FROM notification_overdue_dedup").all(),
        db.prepare("SELECT * FROM notification_events").all(),
      ];
      const before = tasks();
      const existingNotices = notices();
      const revisions = metadata();
      const migrate = () => {
        db.exec(
          readFileSync("migrations/0007_simplify_task_status.sql", "utf8"),
        );
      };
      // D1 applies each migration inside a transaction.
      db.exec("BEGIN");
      if (scenario === "overflow") {
        expect(migrate).toThrow(/CHECK constraint failed/);
        db.exec("ROLLBACK");
        expect(metadata()).toEqual(revisions);
        expect(tasks()).toEqual(before);
      } else {
        migrate();
        db.exec("COMMIT");
        expect(tasks()).toEqual(
          before.map((row) => ({
            ...row,
            status: row.status === "completed" ? "completed" : "todo",
          })),
        );
        expect(metadata()).toMatchObject({
          revision: scenario === "canonical" ? 8 : 9,
          slot_1_revision: scenario === "canonical" ? 4 : 5,
          slot_2_revision: scenario === "shared" ? 7 : 6,
        });
        expect(() => {
          db.exec("UPDATE tasks SET assignee_uid='b' WHERE id='private'");
        }).toThrow(/invalid private task ownership/);
      }
      expect(notices()).toEqual(existingNotices);
    } finally {
      db.close();
    }
  },
);
