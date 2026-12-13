import { config } from "dotenv";
import { closeAll, getDb } from "@/db/client";
import { seedAll } from "./seed-lib";

config({ path: ".env" });

seedAll(getDb())
  .then(() => console.log("seed: OK"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeAll());
