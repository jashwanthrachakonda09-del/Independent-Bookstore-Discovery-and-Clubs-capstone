import { connect } from "mongoose";
import { env } from "./config.js";
import { app } from "./app.js";
import { expireStaleHolds } from "./services/reservation.service.js";

//function to connect to db
async function connectDB() {
  try {
    await connect(env.dbUrl);
    console.log("Connected to database server");
    app.listen(env.port, () => console.log(`server listening on port ${env.port}`));

    // every 5 minutes: abandoned holds go back on the shelf
    setInterval(() => expireStaleHolds().catch((e) => console.log("Expiry error:", e.message)), 5 * 60 * 1000);
  } catch (err) {
    console.log("Err in DB connection :", err);
  }
}

connectDB();
