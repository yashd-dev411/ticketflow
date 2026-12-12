import { createServer } from "node:http";
import { request as httpsRequest } from "node:https";
import { createReadStream, existsSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const PORT = Number(process.env.PORT ?? 3000);

const API_HOST =
  process.env.API_HOST ?? "ticketflowbackend-production.up.railway.app";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

function proxy(req, res) {
  const upstream = httpsRequest(
    {
      hostname: API_HOST,
      port: 443,
      path: req.url,
      method: req.method,
      headers: req.headers,
    },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    }
  );

  upstream.on("error", (error) => {
    console.error("Proxy error:", error);
    res.writeHead(502, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        error: "Cannot reach the server. Check that the API is running.",
      })
    );
  });

  req.pipe(upstream);
}

function sendFile(res, file) {
  res.writeHead(200, {
    "content-type": MIME[extname(file)] ?? "application/octet-stream",
    "cache-control": "no-cache",
  });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  if (req.url?.startsWith("/api")) {
    return proxy(req, res);
  }

  const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const candidate = normalize(join(dist, urlPath));
  const withinDist = candidate.startsWith(dist);

  if (withinDist && existsSync(candidate) && statSync(candidate).isFile()) {
    return sendFile(res, candidate);
  }

  const index = join(dist, "index.html");

  if (!existsSync(index)) {
    res.writeHead(503, { "content-type": "text/plain" });
    return res.end("Frontend build missing. Run: npm run build -w frontend");
  }

  return sendFile(res, index);
}).listen(PORT, () => {
  console.log(
    `TicketFlow web listening on port ${PORT} and proxying /api to https://${API_HOST}`
  );
});
