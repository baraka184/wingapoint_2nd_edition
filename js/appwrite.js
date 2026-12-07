import {
  Client,
  Account,
  TablesDB,
  Storage,
  Functions,
  ID,
  Query,
} from "https://cdn.jsdelivr.net/npm/appwrite@29.3.1/+esm";
import { CONFIG } from "./config.js";

const client = new Client()
  .setEndpoint(CONFIG.ENDPOINT)
  .setProject(CONFIG.PROJECT_ID);

export const account = new Account(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
export const functions = new Functions(client);
export { client, ID, Query };
