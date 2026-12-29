import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const sqlFile = "ops/newsletter/install-topic-retention.sql";

describe("GEM Today database retention", () => {
  it("fails before scheduling when the private topic tables are absent", async () => {
    const db = new PGlite();
    try {
      await db.exec("create schema cron; create function cron.schedule(text,text,text) returns int language sql as 'select 1'");
      await expect(db.exec(await readFile(sqlFile, "utf8"))).rejects.toThrow("Apply the reviewed topic migrations");
    } finally {
      await db.close();
    }
  });

  it("bounds a cleanup pass and preserves live consent and opt-out evidence", async () => {
    const db = new PGlite();
    try {
      await db.exec("create role anon; create role authenticated");
      for (const id of ["20261218000100_newsletter_topics", "20261218000200_newsletter_topic_opt_out", "20261218000300_newsletter_topic_confirmation_budget", "20261218000400_catalog_source"]) {
        await db.exec(await readFile(`prisma/migrations/${id}/migration.sql`, "utf8"));
      }
      const installSql = await readFile(sqlFile, "utf8");
      await db.exec(`
        create schema cron;
        create table cron.job (
          id int generated always as identity primary key,
          name text unique not null, cadence text not null, command text not null
        );
        create function cron.schedule(text,text,text) returns int language sql as
        $stub$
          insert into cron.job (name,cadence,command) values ($1,$2,$3)
          on conflict (name) do update set cadence = excluded.cadence, command = excluded.command
          returning id;
        $stub$;
      `);
      await db.exec(installSql);
      await db.exec(installSql);
      const jobs = await db.query<{name: string; cadence: string; command: string}>("select name,cadence,command from cron.job");
      expect(jobs.rows).toHaveLength(1);
      expect(jobs.rows[0]).toMatchObject({ name: "gem-today-topic-retention", cadence: "17 * * * *" });
      const cmd = jobs.rows[0].command;

      await db.exec(`
        INSERT INTO public.newsletter_topic_confirmations (token_hash,email,topics,consent_version,expires_at)
        SELECT lpad(n::text,64,'0'),'expiry-'||n||'@example.invalid',ARRAY['catalog-preflight'],'test',
          CASE WHEN n <= 501 THEN now()-interval '5 minutes' ELSE now()+interval '5 minutes' END
        FROM generate_series(1,502) AS n;
        INSERT INTO public.newsletter_topic_confirmation_attempts (recipient_key,attempted_at)
        SELECT lpad(n::text,64,'0'), CASE WHEN n <= 503 THEN now()-interval '25 hours' ELSE now()-interval '23 hours' END
        FROM generate_series(1,504) AS n;
        INSERT INTO public.newsletter_topic_grants (email,topic,consent_version,consent_at)
          VALUES ('retained@example.invalid','catalog-preflight','test',now());
        INSERT INTO public.newsletter_topic_suppressions (email,topic)
          VALUES ('retained@example.invalid','catalog-preflight');
        INSERT INTO public.newsletter_topic_unsubscribe_tokens (token_hash,email,topic)
          VALUES (repeat('g',64),'retained@example.invalid','catalog-preflight');
      `);

      const expected = async (pending: number, attempts: number) => {
        const { rows } = await db.query(`SELECT
          (SELECT count(*)::int FROM public.newsletter_topic_confirmations) AS pending,
          (SELECT count(*)::int FROM public.newsletter_topic_confirmation_attempts) AS attempts,
          (SELECT count(*)::int FROM public.newsletter_topic_grants) AS grants,
          (SELECT count(*)::int FROM public.newsletter_topic_suppressions) AS opt_outs,
          (SELECT count(*)::int FROM public.newsletter_topic_unsubscribe_tokens) AS unsubscribe_links`);
        expect(rows).toEqual([{ pending, attempts, grants: 1, opt_outs: 1, unsubscribe_links: 1 }]);
      };

      await db.exec(cmd);
      await expected(2, 4);
      await db.exec(cmd);
      await expected(1, 1);
      await db.exec(cmd);
      await expected(1, 1);
    } finally {
      await db.close();
    }
  }, 12000);
});
