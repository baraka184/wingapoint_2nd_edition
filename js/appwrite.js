import {
  Client,
  Account,
  Databases,
  Storage,
  Functions,
  ID,
  Query,
} from "https://cdn.jsdelivr.net/npm/appwrite@18/+esm";
import { CONFIG } from "./config.js";

const client = new Client()
  .setEndpoint(CONFIG.ENDPOINT)
  .setProject(CONFIG.PROJECT_ID);

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);
export const functions = new Functions(client);
export { client, ID, Query };
