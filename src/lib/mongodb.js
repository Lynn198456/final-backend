
import { MongoClient } from "mongodb";

const options = {};
let globalClientPromise;

export function getClientPromise() {
  const configuredUri = process.env.MONGODB_URI?.trim();
  const isPlaceholder = configuredUri?.includes("<Your Mongo Connection String here>");
  const uri = !configuredUri || isPlaceholder ? "mongodb://127.0.0.1:27017" : configuredUri;

  if (!uri) {
    throw new Error("Please add your Mongo URI to .env.local or set MONGODB_URI env variable");
  }
  if (process.env.NODE_ENV === "development") {
    if (!globalClientPromise) {
      const client = new MongoClient(uri, options);
      globalClientPromise = client.connect();
    }
    return globalClientPromise;
  } else {
    const client = new MongoClient(uri, options);
    return client.connect();
  }
}
