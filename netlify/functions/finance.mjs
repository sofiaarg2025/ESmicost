import pg from 'pg';
import { getConnectionString } from '@netlify/database';
import { createApi } from '../lib/api.mjs';
import { setupHash } from '../lib/setup-hash.mjs';
let pool;
const query = (text, values) => {
  pool ||= new pg.Pool({ connectionString: getConnectionString(), max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 20000 });
  return pool.query(text, values);
};
export default createApi(query, { setupHash });
