import { mongoMigrateCli } from 'mongo-migrate-ts';
import { validateEnv } from '../src/config/env.config';

const MONGO_DB_URL = validateEnv()!.MONGO_DB_URL;

mongoMigrateCli({
  uri: MONGO_DB_URL,
//   database: 'db',
  migrationsDir: __dirname,
  migrationsCollection: 'migrations_collection',
});