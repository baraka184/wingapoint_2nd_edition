// WingaPoint — the ONLY file you edit to point the app at your Appwrite project.
// Never put an API key here. This file is public; the Project ID is safe, API keys are not.

export const CONFIG = {
  // Appwrite Cloud endpoints are regional, e.g. https://fra.cloud.appwrite.io/v1
  // Copy the exact value from Project -> Settings -> API Endpoint.
  ENDPOINT: "https://fra.cloud.appwrite.io/v1",
  PROJECT_ID: "6b1719f8000288fa9fcf",

  DATABASE_ID: "wingapoint",
  COLLECTIONS: {
    profiles: "profiles",
  },
  BUCKETS: {
    selfies: "selfies",
    documents: "documents",
  },
};
