// Appwrite Function: runs when a new user signs up (event: users.*.create).
// Creates the user's profile row with the default "buyer" role.
// Roles are written ONLY by Functions, so users can never grant themselves
// shop_owner / winga / driver / admin from the browser.

import { Client, TablesDB, Users, Permission, Role } from "node-appwrite";

const DATABASE_ID = "wingapoint";
const PROFILES = "profiles";

export default async ({ req, res, log, error }) => {
  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers["x-appwrite-key"]);

  const tables = new TablesDB(client);
  const users = new Users(client);

  const user = req.bodyJson;
  if (!user || !user.$id) {
    error("No user payload received.");
    return res.json({ ok: false }, 400);
  }

  try {
    await tables.createRow({
      databaseId: DATABASE_ID,
      tableId: PROFILES,
      rowId: user.$id,
      data: {
        name: user.name || "User",
        email: user.email || "",
        roles: ["buyer"],
        status: "active",
      },
      // The user may read their own profile. Nobody but a Function can change it.
      permissions: [Permission.read(Role.user(user.$id))],
    });
    await users.updateLabels({ userId: user.$id, labels: ["buyer"] });
    log(`Profile created for ${user.$id}`);
    return res.json({ ok: true });
  } catch (e) {
    if (e.code === 409) {
      log(`Profile already exists for ${user.$id}`);
      return res.json({ ok: true });
    }
    error(e.message);
    return res.json({ ok: false }, 500);
  }
};
