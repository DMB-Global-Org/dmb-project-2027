import { eq } from 'drizzle-orm';
import { createTestDb, type TestDb } from '../../test/support/test-db.js';
import { auditLog, contacts } from '../db/schema/index.js';
import { AuditService } from './audit.service.js';
import { destroyContactKey, openEntry } from './contact-seal.js';

describe('personal data of a contact in the log (decision 150)', () => {
  let testDb: TestDb;
  let audit: AuditService;

  beforeAll(() => {
    testDb = createTestDb();
    audit = new AuditService(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  const newContact = async (email: string) => {
    const [row] = await testDb.db
      .insert(contacts)
      .values({ firstName: 'Test', email })
      .returning({ id: contacts.id });
    return row!.id;
  };

  const record = async (contactId: string, email: string) => {
    await audit.record(testDb.db, {
      actorAccountId: null,
      action: 'contact.create',
      objectType: 'contact',
      objectId: contactId,
      contactId,
      after: { email },
      meta: { ip: '203.0.113.7', userAgent: 'guest phone' },
    });
    const [entry] = await testDb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.subjectContactId, contactId));
    return entry!;
  };

  it('stores no plain data and opens it with the key', async () => {
    const id = await newContact('sealed@example.test');
    const entry = await record(id, 'sealed@example.test');

    expect(entry).toMatchObject({
      before: null,
      after: null,
      ip: null,
      userAgent: null,
    });
    expect(entry.sealed).not.toContain('example');
    await expect(openEntry(testDb.db, id, entry.sealed!)).resolves.toEqual({
      before: null,
      after: { email: 'sealed@example.test' },
      ip: '203.0.113.7',
      userAgent: 'guest phone',
    });
  });

  it('cannot be read after the key is destroyed', async () => {
    const id = await newContact('gone@example.test');
    const entry = await record(id, 'gone@example.test');

    await destroyContactKey(testDb.db, id);

    await expect(openEntry(testDb.db, id, entry.sealed!)).resolves.toBeNull();
  });

  it('loses the key together with a deleted record', async () => {
    const id = await newContact('deleted@example.test');
    const entry = await record(id, 'deleted@example.test');

    await testDb.db.delete(contacts).where(eq(contacts.id, id));

    await expect(openEntry(testDb.db, id, entry.sealed!)).resolves.toBeNull();
  });
});
