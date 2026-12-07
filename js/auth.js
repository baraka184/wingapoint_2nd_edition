import { account, tablesDB, ID } from "./appwrite.js";
import { CONFIG } from "./config.js";

// Folder URL of the current page, used to build email links (verify, reset).
const baseUrl = () =>
  location.origin + location.pathname.replace(/[^/]*$/, "");

export async function getUser() {
  try {
    return await account.get();
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getUser();
  if (!user) {
    location.replace("login.html");
    return null;
  }
  return user;
}

export async function redirectIfLoggedIn() {
  if (await getUser()) location.replace("dashboard.html");
}

export async function signUp({ name, email, password }) {
  await account.create(ID.unique(), email, password, name);
  await account.createEmailPasswordSession(email, password);
  try {
    await account.createVerification(baseUrl() + "verify.html");
  } catch (e) {
    console.warn("Verification email not sent:", e.message);
  }
}

export async function logIn({ email, password }) {
  await account.createEmailPasswordSession(email, password);
}

export async function logOut() {
  try {
    await account.deleteSession("current");
  } finally {
    location.replace("login.html");
  }
}

export const resendVerification = () =>
  account.createVerification(baseUrl() + "verify.html");

export const confirmVerification = (userId, secret) =>
  account.updateVerification(userId, secret);

export const requestPasswordReset = (email) =>
  account.createRecovery(email, baseUrl() + "reset.html");

export const confirmPasswordReset = (userId, secret, password) =>
  account.updateRecovery(userId, secret, password);

// The profile (roles, status) is created server-side by the on-user-create
// Function right after signup, so it may take a moment to appear.
export async function getProfile(userId, tries = 8) {
  for (let i = 0; i < tries; i++) {
    try {
      return await tablesDB.getRow(
        CONFIG.DATABASE_ID,
        CONFIG.TABLES.profiles,
        userId
      );
    } catch (e) {
      if (e.code === 404) {
        // The Function may not have created the row yet. Wait and retry.
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      // Any other error (permissions, network, missing table): don't crash the page.
      console.warn("Could not load profile:", e.message);
      return null;
    }
  }
  return null;
}

export function friendlyError(e) {
  // A failed network request throws a plain TypeError, not an Appwrite error.
  if (e instanceof TypeError) {
    return "Can't reach the server. Check your connection and your Appwrite endpoint in config.js.";
  }
  switch (e?.code) {
    case 401:
      return "Wrong email or password.";
    case 409:
      return "An account with this email already exists.";
    case 429:
      return "Too many attempts. Wait a minute and try again.";
    case 0:
      return "Can't reach the server. Check your connection and your Appwrite endpoint in config.js.";
    default:
      return e?.message || "Something went wrong. Try again.";
  }
}
