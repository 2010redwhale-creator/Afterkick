import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import worker from './dist/server/index.js';

const db = new DatabaseSync(':memory:');
for (const file of readdirSync(new URL('./drizzle', import.meta.url)).sort()) {
  if (file.endsWith('.sql')) db.exec(readFileSync(new URL('./drizzle/' + file, import.meta.url), 'utf8'));
}

const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...params) {
        return {
          first: async () => statement.get(...params),
          run: async () => ({ meta: statement.run(...params) })
        };
      }
    };
  }
};

const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  try {
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req;
    const response = await worker.fetch(new Request('http://' + req.headers.host + req.url, {
      method: req.method, headers: req.headers, body, duplex: 'half'
    }), { DB });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(port, '0.0.0.0', () => console.log('AFTERKICK is listening on port ' + port));
