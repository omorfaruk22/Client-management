import { MongoClient, type Db, type IndexSpecification } from "mongodb";
import { KINDS } from "./types";
import type { Doc, DocStore, Kind } from "./types";

const globalForMongo = globalThis as unknown as {
  __mongoClient?: Promise<MongoClient>;
  __mongoDb?: Db;
  __mongoIndexes?: Promise<void>;
};

/**
 * Indexes the queries the app actually runs.
 *
 * `list(kind, userId)` filters on `userId` and the detail pages look rows up by
 * their parent id, but the only guaranteed index used to be `_id`, so every
 * one of those was a collection scan. Created once per process, in the
 * background: if Atlas is slow to build them the request is not blocked.
 */
const USER_SCOPED: Kind[] = [
  KINDS.clients,
  KINDS.projects,
  KINDS.tasks,
  KINDS.invoices,
  KINDS.quotations,
  KINDS.payments,
  KINDS.expenses,
  KINDS.leads,
  KINDS.deals,
  KINDS.tickets,
  KINDS.interactions,
  KINDS.contacts,
  KINDS.products,
  KINDS.notes,
  KINDS.activity,
  KINDS.notifications,
  KINDS.campaigns,
  KINDS.messages,
  KINDS.timeEntries,
  KINDS.attachments,
  KINDS.kbArticles,
  KINDS.customFields,
  KINDS.automationRules,
  KINDS.automationRuns,
  KINDS.recurringInvoices,
  KINDS.auditLogs,
  KINDS.webhooks,
  KINDS.emails,
];

const EXTRA_INDEXES: Array<[Kind, IndexSpecification]> = [
  [KINDS.notifications, { userId: 1, readAt: 1 }],
  [KINDS.invoices, { userId: 1, status: 1 }],
  [KINDS.invoices, { clientId: 1 }],
  [KINDS.payments, { invoiceId: 1 }],
  [KINDS.quotations, { clientId: 1 }],
  [KINDS.projects, { clientId: 1 }],
  [KINDS.tasks, { projectId: 1 }],
  [KINDS.tasks, { userId: 1, status: 1 }],
  [KINDS.activity, { userId: 1, createdAt: -1 }],
  [KINDS.notifications, { userId: 1, createdAt: -1 }],
  [KINDS.recurringInvoices, { userId: 1, status: 1 }],
  [KINDS.users, { email: 1 }],
];

function ensureIndexes(db: Db) {
  if (globalForMongo.__mongoIndexes) return globalForMongo.__mongoIndexes;
  const jobs: Promise<unknown>[] = [
    ...USER_SCOPED.map((kind) => db.collection(kind).createIndex({ userId: 1 })),
    ...EXTRA_INDEXES.map(([kind, spec]) => db.collection(kind).createIndex(spec)),
  ];
  globalForMongo.__mongoIndexes = Promise.all(
    jobs.map((job) => job.catch(() => null)),
  ).then(() => undefined);
  return globalForMongo.__mongoIndexes;
}

function dbNameFromUri(uri: string) {
  if (process.env.MONGODB_DB) return process.env.MONGODB_DB;
  try {
    const path = new URL(uri).pathname.replace(/^\//, "");
    return path || "client_management";
  } catch {
    return "client_management";
  }
}

async function getDb(): Promise<Db> {
  if (globalForMongo.__mongoDb) return globalForMongo.__mongoDb;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  if (!globalForMongo.__mongoClient) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    globalForMongo.__mongoClient = client.connect();
  }

  const client = await globalForMongo.__mongoClient;
  const db = client.db(dbNameFromUri(uri));
  globalForMongo.__mongoDb = db;
  // Fire and forget: the first queries may still scan, but the build runs in
  // the background instead of delaying the page that triggered it.
  void ensureIndexes(db);
  return db;
}

const clean = <T,>(doc: Record<string, any> | null): T | null => {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  // Documents store the domain id as `_id`; every repository read needs `id`,
  // so restore it here instead of dropping it.
  return { ...rest, id: String(_id) } as T;
};

export function createMongoStore(): DocStore {
  return {
    driver: "mongodb",

    async all<T extends Doc>(kind: Kind) {
      const db = await getDb();
      const docs = await db.collection(kind).find({}).limit(5000).toArray();
      return docs.map((d) => clean<T>(d) as T);
    },

    async list<T extends Doc>(kind: Kind, userId: string) {
      const db = await getDb();
      const docs = await db
        .collection(kind)
        .find({ userId })
        .limit(5000)
        .toArray();
      return docs.map((d) => clean<T>(d) as T);
    },

    async get<T extends Doc>(kind: Kind, id: string) {
      const db = await getDb();
      const doc = await db.collection(kind).findOne({ _id: id as any });
      return clean<T>(doc);
    },

    async put(kind: Kind, doc: Doc) {
      const db = await getDb();
      const { id, ...rest } = doc;
      await db
        .collection(kind)
        .replaceOne({ _id: id as any }, { _id: id as any, ...rest }, { upsert: true });
    },

    async remove(kind: Kind, id: string) {
      const db = await getDb();
      await db.collection(kind).deleteOne({ _id: id as any });
    },

    async nextSeq(name: string) {
      const db = await getDb();
      const result = await db
        .collection("counters")
        .findOneAndUpdate(
          { _id: name as any },
          { $inc: { value: 1 } },
          { upsert: true, returnDocument: "after" },
        );
      return (result?.value as number) ?? 1;
    },
  };
}
