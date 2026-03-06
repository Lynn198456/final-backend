
// REFERENCE: This file is provided as an example for creating indexes.
// Students must add a similar index for the Book collection as required in the exam.
import { getClientPromise } from "@/lib/mongodb";
import { getDbName, getUserCollectionName } from "@/lib/dbConfig";

export async function ensureIndexes() {
  const DB_NAME = getDbName();
  const USER_COLLECTION = getUserCollectionName();
  const client = await getClientPromise();
  const db = client.db(DB_NAME);
  const userCollection = db.collection(USER_COLLECTION);
  await userCollection.createIndex({ username: 1 }, { unique: true });
  await userCollection.createIndex({ email: 1 }, { unique: true });
}
