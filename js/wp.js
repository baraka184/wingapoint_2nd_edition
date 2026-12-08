// WingaPoint client helpers. Needs js/vendor/appwrite.js and js/config.js loaded first.
// Everything that talks to Appwrite goes through window.WP so the pages stay simple.
(function () {
  const C = window.WP_CONFIG;
  const A = window.Appwrite;
  const client = new A.Client().setEndpoint(C.ENDPOINT).setProject(C.PROJECT_ID);
  const account = new A.Account(client);
  const tables = new A.TablesDB(client);
  const storage = new A.Storage(client);
  const ID = A.ID;
  const Query = A.Query;
  const DB = C.DATABASE_ID;

  const PENDING_KEY = "wp_pending_signup";
  const dir = () => location.origin + location.pathname.replace(/[^/]*$/, "");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const uniq = (a) => [...new Set(a.filter(Boolean))];

  function friendlyError(e) {
    switch (e && e.code) {
      case 401:
        return "Wrong email or password.";
      case 409:
        return "An account with this email already exists. If you never verified it, log in to get a new code.";
      case 429:
        return "Too many attempts. Wait a minute and try again.";
      case 0:
        return "Cannot reach the server. Check your internet connection.";
      default:
        return (e && e.message) || "Something went wrong. Please try again.";
    }
  }

  function escapeHTML(str) {
    const d = document.createElement("div");
    d.appendChild(document.createTextNode(str == null ? "" : String(str)));
    return d.innerHTML;
  }

  // ---------- session ----------
  async function getUser() {
    try {
      return await account.get();
    } catch (e) {
      return null;
    }
  }

  async function requireUser() {
    const user = await getUser();
    if (!user) {
      location.replace("login.html");
      return null;
    }
    return user;
  }

  function nameParts(user) {
    const p = (user && user.prefs) || {};
    const bits = String((user && user.name) || "").trim().split(/\s+/);
    return {
      first: p.first_name || bits[0] || "",
      last: p.last_name || bits.slice(1).join(" "),
    };
  }

  // The profile row (roles) is created by the on-user-create Function right after signup.
  async function getProfile(userId, tries) {
    tries = tries || 1;
    for (let i = 0; i < tries; i++) {
      try {
        return await tables.getRow({ databaseId: DB, tableId: "profiles", rowId: userId });
      } catch (e) {
        if (e.code !== 404) return null;
        if (i < tries - 1) await sleep(800);
      }
    }
    return null;
  }

  async function getRoles(userId) {
    const p = await getProfile(userId, 8);
    return p && p.roles && p.roles.length ? p.roles : ["buyer"];
  }

  function primaryRole(roles) {
    for (const r of ["winga", "shop_owner", "driver"]) if (roles.includes(r)) return r;
    return "buyer";
  }

  // admin.html / superadmin.html are not ported yet, so every role lands on the dashboard.
  function redirectByRoles() {
    location.replace("dashboard.html");
  }

  // ---------- sign up with email OTP ----------
  async function signUp(f) {
    const userId = ID.unique();
    await account.create({
      userId,
      email: f.email,
      password: f.password,
      name: (f.first_name + " " + f.last_name).trim(),
    });
    await account.createEmailToken({ userId, email: f.email });
    sessionStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        userId,
        email: f.email,
        first_name: f.first_name,
        last_name: f.last_name,
        phone: f.phone_number,
      })
    );
  }

  const getPending = () => {
    try {
      return JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
    } catch (e) {
      return null;
    }
  };

  async function verifyOtp(code) {
    const p = getPending();
    if (!p) throw new Error("Your signup session expired. Please sign up or log in again.");
    await account.createSession({ userId: p.userId, secret: code });
    try {
      await account.updatePrefs({
        prefs: { first_name: p.first_name, last_name: p.last_name, phone: p.phone },
      });
    } catch (e) {
      /* not critical */
    }
    sessionStorage.removeItem(PENDING_KEY);
  }

  async function resendOtp() {
    const p = getPending();
    if (!p) throw new Error("Your signup session expired. Please sign up or log in again.");
    await account.createEmailToken({ userId: p.userId, email: p.email });
  }

  // Returns {needsOtp:true} when the email was never verified.
  async function login(email, password) {
    await account.createEmailPasswordSession({ email, password });
    const user = await account.get();
    if (!user.emailVerification) {
      try {
        await account.deleteSession({ sessionId: "current" });
      } catch (e) {
        /* keep going: the OTP step below is what matters */
      }
      await account.createEmailToken({ userId: user.$id, email });
      const bits = String(user.name || "").split(/\s+/);
      sessionStorage.setItem(
        PENDING_KEY,
        JSON.stringify({
          userId: user.$id,
          email,
          first_name: (user.prefs && user.prefs.first_name) || bits[0] || "",
          last_name: (user.prefs && user.prefs.last_name) || bits.slice(1).join(" "),
          phone: (user.prefs && user.prefs.phone) || "",
        })
      );
      return { needsOtp: true };
    }
    return { needsOtp: false };
  }

  async function logout() {
    try {
      await account.deleteSession({ sessionId: "current" });
    } catch (e) {
      /* already logged out */
    }
    location.replace("login.html");
  }

  const sendReset = (email) =>
    account.createRecovery({ email, url: dir() + "new-password.html" });

  const resetPassword = (userId, secret, password) =>
    account.updateRecovery({ userId, secret, password });

  // ---------- marketplace data ----------
  function fileUrl(fileId) {
    if (!fileId) return "";
    return String(storage.getFileView({ bucketId: C.BUCKET_IMAGES, fileId }));
  }

  async function listProducts(categoryId) {
    const q = [Query.equal("is_active", true), Query.orderDesc("$createdAt"), Query.limit(60)];
    if (categoryId > 0) q.push(Query.equal("category_id", String(categoryId)));
    const res = await tables.listRows({ databaseId: DB, tableId: "products", queries: q });
    const rows = res.rows || [];
    if (!rows.length) return [];

    const shopIds = uniq(rows.map((r) => r.shop_id));
    const prodIds = rows.map((r) => r.$id);
    const [shops, imgs] = await Promise.all([
      tables.listRows({
        databaseId: DB,
        tableId: "shops",
        queries: [Query.equal("$id", shopIds), Query.limit(100)],
      }),
      tables.listRows({
        databaseId: DB,
        tableId: "product_images",
        queries: [Query.equal("product_id", prodIds), Query.equal("is_main", true), Query.limit(100)],
      }),
    ]);
    const shopName = {};
    (shops.rows || []).forEach((s) => (shopName[s.$id] = s.shop_name));
    const imgOf = {};
    (imgs.rows || []).forEach((i) => (imgOf[i.product_id] = i.file_id));

    return rows.map((r) => ({
      id: r.$id,
      title: r.title,
      price: r.price,
      shop_name: shopName[r.shop_id] || "Official Shop",
      image_url: fileUrl(imgOf[r.$id]),
    }));
  }

  async function listMyOrders(userId) {
    const res = await tables.listRows({
      databaseId: DB,
      tableId: "orders",
      queries: [Query.equal("customer_id", userId), Query.orderDesc("$createdAt"), Query.limit(25)],
    });
    const rows = res.rows || [];
    if (!rows.length) return [];
    const shopIds = uniq(rows.map((r) => r.shop_id));
    const [shops, items] = await Promise.all([
      shopIds.length
        ? tables.listRows({
            databaseId: DB,
            tableId: "shops",
            queries: [Query.equal("$id", shopIds), Query.limit(100)],
          })
        : { rows: [] },
      tables.listRows({
        databaseId: DB,
        tableId: "order_items",
        queries: [Query.equal("order_id", rows.map((r) => r.$id)), Query.limit(200)],
      }),
    ]);
    const shopName = {};
    (shops.rows || []).forEach((s) => (shopName[s.$id] = s.shop_name));
    const count = {};
    (items.rows || []).forEach((i) => (count[i.order_id] = (count[i.order_id] || 0) + i.quantity));
    return rows.map((r) => ({
      id: r.$id,
      items: count[r.$id] || 0,
      shop_name: shopName[r.shop_id] || "-",
      total: r.total_amount,
      fulfillment: r.fulfillment_type,
      vehicle: r.vehicle_type,
      status: r.order_status,
    }));
  }

  // True while an order is in escrow or on its way (name changes are locked then).
  async function hasPendingTransaction(userId) {
    try {
      const res = await tables.listRows({
        databaseId: DB,
        tableId: "orders",
        queries: [
          Query.equal("customer_id", userId),
          Query.equal("order_status", ["paid_escrow", "ready_for_delivery", "picked_up", "delivered"]),
          Query.limit(1),
        ],
      });
      return (res.rows || []).length > 0;
    } catch (e) {
      return false;
    }
  }

  // Latest pending/rejected partner application (shop, winga or driver).
  async function getApplicationStatus(userId) {
    const sources = [
      ["shops", "owner_id", "shop_owner"],
      ["winga_profiles", "user_id", "winga"],
      ["drivers", "user_id", "driver"],
    ];
    for (const [tableId, col, role] of sources) {
      try {
        const res = await tables.listRows({
          databaseId: DB,
          tableId,
          queries: [Query.equal(col, userId), Query.limit(1)],
        });
        const row = (res.rows || [])[0];
        if (!row) continue;
        const st = row.verification_status;
        if (st === "pending" || st === "under_review") return { requested_role: role, status: "pending" };
        if (st === "rejected") return { requested_role: role, status: "rejected" };
      } catch (e) {
        /* no access or table empty */
      }
    }
    return null;
  }

  async function updateProfile(user, f) {
    const name = (f.first_name + " " + f.last_name).trim();
    if (name && name !== user.name) await account.updateName({ name });
    await account.updatePrefs({
      prefs: Object.assign({}, user.prefs || {}, { first_name: f.first_name, last_name: f.last_name }),
    });
    if (f.newPassword) {
      await account.updatePassword({ password: f.newPassword, oldPassword: f.currentPassword });
    }
  }

  window.WP = {
    client, account, tables, storage, ID, Query,
    friendlyError, escapeHTML,
    getUser, requireUser, nameParts, getProfile, getRoles, primaryRole, redirectByRoles,
    signUp, verifyOtp, resendOtp, getPending, login, logout, sendReset, resetPassword,
    fileUrl, listProducts, listMyOrders, hasPendingTransaction, getApplicationStatus, updateProfile,
  };
})();
