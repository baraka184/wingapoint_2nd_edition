// Appwrite Function: runs when a new user signs up (event: users.*.create).
// Creates the user's profile with the default "buyer" role.
// Roles are written ONLY here (and later by admin Functions) so users can never
// grant themselves shop_owner / winga / driver / admin from the browser.

import { Client, Databases, Users, Permission, Role } from "node-appwrite";

const DATABASE_ID = "wingapoint";
const PROFILES = "profiles";

export default async ({ req, res, log, error }) => {
  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers["x-appwrite-key"]);

  const databases = new Databases(client);
  const users = new Users(client);

  const user = req.bodyJson;
  if (!user || !user.$id) {
    error("No user payload received.");
    return res.json({ ok: false }, 400);
  }

  try {
    await databases.createDocument(
      DATABASE_ID,
      PROFILES,
      user.$id,
      {
        name: user.name || "",
        email: user.email || "",
        roles: ["buyer"],
        status: "active",
      },
      // The user may read their own profile. Nobody but this Function can change it.
      [Permission.read(Role.user(user.$id))]
    );
    await users.updateLabels(user.$id, ["buyer"]);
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
