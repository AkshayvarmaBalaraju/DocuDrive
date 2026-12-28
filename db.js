const { MongoClient } = require("mongodb");
const path = require("node:path");
const fs = require("node:fs/promises");
async function connect(test = false) {
  let instance,
    uri = test ? null : process.env.MONGODB_URI;
  if (!uri) {
    process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(
      "node_modules/.cache/mongo",
    );
    const { MongoMemoryServer } = require("mongodb-memory-server-core");
    const dbPath = path.resolve("data/mongo");
    if (!test) await fs.mkdir(dbPath, { recursive: true });
    instance = await MongoMemoryServer.create({
      instance: test ? {} : { dbPath },
    });
    uri = instance.getUri();
  }
  const client = await MongoClient.connect(uri);
  const db = client.db("docudrive");
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("rooms").createIndex({ code: 1 }, { unique: true });
  await db
    .collection("docs")
    .createIndex({ scope: 1, digest: 1 }, { unique: true });
  await db
    .collection("sessions")
    .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  return {
    db,
    close: async () => {
      await client.close();
      await instance?.stop({ doCleanup: test });
    },
  };
}
module.exports = connect;
