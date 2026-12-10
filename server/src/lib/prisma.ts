import { secureDatabaseUrl } from "./databaseUrl.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { required } from "./config.js";

export const databaseUrl = secureDatabaseUrl(required("DATABASE_URL"));
const adapter = new PrismaPg({ connectionString: databaseUrl, max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 10000 });
export const prisma = new PrismaClient({ adapter });
