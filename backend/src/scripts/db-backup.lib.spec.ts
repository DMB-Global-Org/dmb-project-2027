import {
  DEFAULT_LOCAL_URL,
  backupBaseName,
  createDumpLineFilter,
  dumpFilterStream,
  isOwnedSchema,
  pgDumpArgs,
  resolveDbUrl,
  serverLabel,
  splitConnection,
  timestamp,
  wipeSql,
} from './db-backup.lib.js';

describe('db-backup helpers', () => {
  it('labels a Supabase server with host, port and project ref', () => {
    expect(
      serverLabel(
        'postgresql://postgres.abcdef:pw@aws-0-eu.pooler.supabase.com:5432/postgres',
      ),
    ).toBe('aws-0-eu.pooler.supabase.com-5432-abcdef-postgres');
  });

  it('labels a local server', () => {
    expect(
      serverLabel('postgres://postgres:postgres@localhost:5434/dmb_test'),
    ).toBe('localhost-5434-dmb_test');
  });

  it('formats the timestamp as YYYY-MM-DD_HH-MM-SS', () => {
    expect(timestamp(new Date(2026, 10, 23, 7, 5, 9))).toBe(
      '2026-11-23_07-05-09',
    );
  });

  it('puts server, date and time in the file name', () => {
    const name = backupBaseName(
      'postgres://u:p@localhost:5434/dmb_test',
      new Date(2026, 10, 23, 14, 30, 0),
    );
    expect(name).toBe('localhost-5434-dmb_test_2026-11-23_14-30-00');
  });

  it('keeps only schemas owned by the application', () => {
    const names = [
      'app',
      'drizzle',
      'org_ab12cd34',
      'auth',
      'storage',
      'public',
      'organic',
    ];
    expect(names.filter(isOwnedSchema)).toEqual([
      'app',
      'drizzle',
      'org_ab12cd34',
    ]);
  });

  it('builds pg_dump arguments with one --schema per schema', () => {
    const args = pgDumpArgs(['app', 'org_x'], 'out.sql');
    expect(args).toContain('--schema=app');
    expect(args).toContain('--schema=org_x');
    expect(args).toContain('--file=out.sql');
    expect(args).toContain('--no-owner');
  });

  it('moves the password out of the connection string', () => {
    const { conninfo, env } = splitConnection('postgres://u:p%40ss@h:5432/db');
    expect(conninfo).not.toContain('p%40ss');
    expect(env.PGPASSWORD).toBe('p@ss');
  });

  it('turns GSS encryption off, so an expired Kerberos ticket cannot hang libpq', () => {
    const { env } = splitConnection('postgres://u@h:5432/db', {});
    expect(env.PGGSSENCMODE).toBe('disable');
  });

  it('keeps PGGSSENCMODE when it is set explicitly', () => {
    const { env } = splitConnection('postgres://u@h:5432/db', {
      PGGSSENCMODE: 'prefer',
    });
    expect(env.PGGSSENCMODE).toBe('prefer');
  });
});

describe('local database helpers', () => {
  it('falls back to the docker-compose dev database for DATABASE_URL_LOCAL', () => {
    expect(resolveDbUrl('DATABASE_URL_LOCAL', {})).toBe(DEFAULT_LOCAL_URL);
    expect(
      resolveDbUrl('DATABASE_URL_LOCAL', { DATABASE_URL_LOCAL: 'x://y' }),
    ).toBe('x://y');
  });

  it('requires other variables to be set', () => {
    expect(() => resolveDbUrl('DATABASE_DIRECT_URL', {})).toThrow(/not set/);
  });

  it('wipes only application schemas', () => {
    const sql = wipeSql(['app', 'auth', 'org_a', 'public', 'drizzle']);
    expect(sql).toContain('DROP SCHEMA IF EXISTS "app" CASCADE;');
    expect(sql).toContain('"org_a"');
    expect(sql).toContain('"drizzle"');
    expect(sql).not.toContain('"auth"');
    expect(sql).not.toContain('"public"');
  });
});

describe('restore dump filter', () => {
  const filter = (lines: string[]) => lines.filter(createDumpLineFilter());
  const dropTrigger =
    'DROP TRIGGER IF EXISTS audit_log_no_truncate ON app.audit_log;';
  const attver =
    'ALTER TABLE ONLY app.accounts ALTER COLUMN id SET (pg_attver=49998464);';

  it('drops DROP TRIGGER from the clean section', () => {
    expect(
      filter([dropTrigger, 'DROP TABLE IF EXISTS app.audit_log;']),
    ).toEqual(['DROP TABLE IF EXISTS app.audit_log;']);
  });

  it('keeps DROP TRIGGER after the clean section (e.g. a function body)', () => {
    const lines = ['CREATE FUNCTION app.f() RETURNS void', dropTrigger];
    expect(filter(lines)).toEqual(lines);
  });

  it('keeps CREATE TRIGGER', () => {
    const line =
      'CREATE TRIGGER t BEFORE TRUNCATE ON app.audit_log FOR EACH STATEMENT EXECUTE FUNCTION app.f();';
    expect(filter([line])).toEqual([line]);
  });

  it('drops pg_attver column options, also for quoted columns', () => {
    expect(
      filter([
        'CREATE TABLE app.accounts (',
        attver,
        'ALTER TABLE ONLY app.t ALTER COLUMN "at" SET (pg_attver=1);',
      ]),
    ).toEqual(['CREATE TABLE app.accounts (']);
  });

  it('keeps other column options', () => {
    const line =
      'ALTER TABLE ONLY app.t ALTER COLUMN id SET (n_distinct=100);';
    expect(filter([line])).toEqual([line]);
  });

  it('never touches COPY data', () => {
    const lines = [
      'COPY app.audit_log (v) FROM stdin;',
      dropTrigger,
      attver,
      'CREATE ',
      '\\.',
    ];
    expect(filter(lines)).toEqual(lines);
    expect(filter([...lines, attver])).toEqual(lines);
  });

  it('works on a stream split at any byte, preserving UTF-8', async () => {
    const data = 'COPY app.t (v) FROM stdin;\nZażółć gęślą jaźń\n\\.\n';
    const input = Buffer.from(`${dropTrigger}\n${data}${attver}\n-- koniec`);
    const stream = dumpFilterStream();
    const out: Buffer[] = [];
    stream.on('data', (c: Buffer) => out.push(c));
    const ended = new Promise((resolve) => stream.on('end', resolve));
    for (const byte of input) stream.write(Buffer.from([byte]));
    stream.end();
    await ended;
    expect(Buffer.concat(out).toString('utf8')).toBe(`${data}-- koniec`);
  });
});
