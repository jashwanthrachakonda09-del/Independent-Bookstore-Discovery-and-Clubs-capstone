// Run once:  npm run create-admin
// The ONLY way to make the first administrator (signup can never do it).
import bcrypt from "bcryptjs";
import { connect, disconnect } from "mongoose";
import { env } from "../config.js";
import { UserModel } from "../models/user.model.js";

await connect(env.dbUrl);
const email = (process.env.ADMIN_EMAIL || "admin@bookstore.test").toLowerCase();
const password = process.env.ADMIN_PASSWORD || "Admin@12345";
const passwordHash = await bcrypt.hash(password, 10);
await UserModel.findOneAndUpdate(
  { email },
  { name: "Store Admin", email, passwordHash, role: "admin", emailVerified: true, status: "active" },
  { upsert: true, setDefaultsOnInsert: true }
);
console.log(`Admin ready: ${email}`);
await disconnect();
