// HTTP caching, compression, and the health check.
// Models, textures, fonts, and /vendor stay cached for a year under /v/<id>/.
// The id is the git commit when one is available. A host that unpacked a
// tarball (no .git, no RENDER_GIT_COMMIT) gets a hash of those files' sizes
// and mtimes, so a new deploy is a new URL. The package version is only a
// last resort. The HTML page is not stored. JS and CSS are rechecked every visit (ETag).

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import express from "express";

const IMMUTABLE_PREFIXES = ["/models/", "/textures/", "/vendor/", "/fonts/", "/assets/"];
const AUDIO_EXT = /\.(?:ogg|mp3)$/i;
const TEXT_TYPE = /^(text\/|application\/(javascript|json|xml|xhtml\+xml))/i;
const COMPRESS_CACHE = new Map();
const COMPRESS_CACHE_MAX = 24;

export function commitId(value) {
  const text = String(value || "").trim();
  if (/^[0-9a-f]{7,40}$/i.test(text)) return text.slice(0, 12).toLowerCase();
  return "";
}

export function packageVersion(value) {
  const text = String(value || "").trim();
  if (/^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$/.test(text)) return text;
  return "";
}

const STAMP_FILES = ["package.json", "client/main.js", "client/render.js", "client/index.html", "client/predict.js"];
const STAMP_DIRS = ["client/models", "client/textures", "client/fonts"];

function walkFiles(dir, prefix, out) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walkFiles(path.join(dir, entry.name), rel, out);
    else if (entry.isFile()) out.push(rel);
  }
}

// Size and mtime of the cached art, plus the client files that point at it.
// A GitHub tarball has no .git, but a new commit changes these mtimes.
// The same tree always hashes the same, so tests and restarts stay stable.
export function assetFingerprint(root) {
  if (!root) return "";
  try {
    const rels = [];
    for (const rel of STAMP_FILES) rels.push(rel);
    for (const dir of STAMP_DIRS) walkFiles(path.join(root, dir), dir, rels);
    rels.sort();
    const hash = createHash("sha256");
    let n = 0;
    for (const rel of rels) {
      let info;
      try {
        info = statSync(path.join(root, rel));
      } catch {
        continue;
      }
      if (!info.isFile()) continue;
      hash.update(rel.replaceAll("\\", "/"));
      hash.update("\0");
      hash.update(String(info.size));
      hash.update("\0");
      hash.update(String(Math.round(info.mtimeMs)));
      hash.update("\n");
      n += 1;
    }
    if (!n) return "";
    return hash.digest("hex").slice(0, 12);
  } catch {
    return "";
  }
}

// env wins, then `git rev-parse`, then a fingerprint of the unpacked tree,
// then package.json. The result is safe to put in a URL.
export function resolveAssetVersion({ env = process.env, root, exec, readPackage } = {}) {
  for (const key of ["RENDER_GIT_COMMIT", "SOURCE_VERSION", "GIT_COMMIT"]) {
    const id = commitId(env[key]);
    if (id) return id;
  }
  if (exec) {
    try {
      const id = commitId(exec());
      if (id) return id;
    } catch {
      /* no commit available */
    }
  } else if (root) {
    try {
      const sha = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      const id = commitId(sha);
      if (id) return id;
    } catch {
      /* git is optional; a sleeping host may not have it */
    }
  }
  const stamped = packageVersion(assetFingerprint(root));
  if (stamped) return stamped;
  let version = "";
  if (readPackage) version = readPackage().version;
  else if (root) {
    try {
      version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
    } catch {
      version = "";
    }
  }
  return packageVersion(version) || "0";
}

function immutablePath(pathname) {
  return IMMUTABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function clientFile(clientDir, urlPath) {
  const rel = String(urlPath || "").replace(/^\/+/, "");
  if (!rel || rel.includes("\0")) return null;
  const abs = path.resolve(clientDir, rel);
  if (abs !== clientDir && !abs.startsWith(clientDir + path.sep)) return null;
  return abs;
}

function vary(res) {
  const current = res.getHeader("Vary");
  if (!current) res.setHeader("Vary", "Accept-Encoding");
  else if (!String(current).toLowerCase().split(",").some((part) => part.trim() === "accept-encoding")) {
    res.setHeader("Vary", `${current}, Accept-Encoding`);
  }
}

function compressed(key, produce) {
  if (COMPRESS_CACHE.has(key)) {
    const hit = COMPRESS_CACHE.get(key);
    COMPRESS_CACHE.delete(key);
    COMPRESS_CACHE.set(key, hit);
    return hit;
  }
  const value = produce();
  COMPRESS_CACHE.set(key, value);
  while (COMPRESS_CACHE.size > COMPRESS_CACHE_MAX) {
    const oldest = COMPRESS_CACHE.keys().next().value;
    COMPRESS_CACHE.delete(oldest);
  }
  return value;
}

// gzip or brotli for JS, CSS, JSON, and HTML. Models and images are already compact.
export function compressText(req, res, next) {
  // Music is already compressed. Buffering it would pin the whole file in RAM
  // and would break range streaming. The live host is small.
  if (AUDIO_EXT.test(req.path || "")) return next();
  const accept = String(req.headers["accept-encoding"] || "");
  const brotli = /\bbr\b/.test(accept);
  const gzip = /\bgzip\b/.test(accept);
  if ((!brotli && !gzip) || req.method === "HEAD") return next();

  const chunks = [];
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  res.write = function writeChunk(chunk, encoding, cb) {
    if (typeof encoding === "function") {
      cb = encoding;
      encoding = undefined;
    }
    if (chunk != null && chunk !== "") {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === "string" ? encoding : "utf8"));
    }
    if (typeof cb === "function") cb();
    return true;
  };
  res.end = function endChunk(chunk, encoding, cb) {
    if (typeof chunk === "function") {
      cb = chunk;
      chunk = undefined;
      encoding = undefined;
    } else if (typeof encoding === "function") {
      cb = encoding;
      encoding = undefined;
    }
    if (chunk != null && chunk !== "") {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === "string" ? encoding : "utf8"));
    }
    res.write = write;
    res.end = end;
    const body = chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0);
    const type = String(res.getHeader("Content-Type") || "").split(";")[0].trim();
    const skip = res.statusCode === 204 || res.statusCode === 304 || res.getHeader("Content-Encoding");
    if (skip || !TEXT_TYPE.test(type) || body.length < 1024) {
      return end.call(this, body.length ? body : undefined, cb);
    }
    const coding = brotli ? "br" : "gzip";
    const etag = String(res.getHeader("ETag") || "");
    const key = `${req.path}|${etag}|${coding}|${body.length}`;
    const encoded = compressed(key, () => (
      coding === "br"
        ? brotliCompressSync(body, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } })
        : gzipSync(body, { level: 6 })
    ));
    res.removeHeader("Content-Length");
    res.setHeader("Content-Encoding", coding);
    vary(res);
    res.setHeader("Content-Length", encoded.length);
    return end.call(this, encoded, cb);
  };
  next();
}

function staticHeaders(res, filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (ext === ".ogg") res.setHeader("Content-Type", "audio/ogg");
  else if (ext === ".mp3") res.setHeader("Content-Type", "audio/mpeg");
  if (ext === ".ogg" || ext === ".mp3") res.setHeader("Accept-Ranges", "bytes");
  if (res.locals.immutableAsset) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return;
  }
  // JS and CSS revalidate with the ETag express already set, so an edit shows up
  // on the next refresh. Versioned models and libraries take the branch above.
  res.setHeader("Cache-Control", "no-cache");
}

export function mountHttp(app, { root, assetVersion }) {
  const clientDir = path.join(root, "client");
  const indexPath = path.join(clientDir, "index.html");

  app.use(compressText);

  app.get("/healthz", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true });
  });

  const sendPage = (_req, res) => {
    const html = readFileSync(indexPath, "utf8").replaceAll("__ASSET_VERSION__", assetVersion);
    res.setHeader("Cache-Control", "no-store");
    res.type("html").send(html);
  };
  app.get("/", sendPage);
  app.get("/index.html", sendPage);

  app.get(/\.css$/, (req, res, next) => {
    const file = clientFile(clientDir, req.path);
    if (!file || !file.endsWith(".css")) return next();
    let text;
    try {
      if (!statSync(file).isFile()) return next();
      text = readFileSync(file, "utf8");
    } catch {
      return next();
    }
    const body = text.replaceAll("__ASSET_VERSION__", assetVersion);
    res.setHeader("Cache-Control", "no-cache");
    res.type("css").send(body);
  });

  app.use((req, res, next) => {
    const versioned = req.path.match(/^\/v\/([A-Za-z0-9._-]+)(\/.*)$/);
    if (versioned) {
      const rest = versioned[2];
      if (!immutablePath(rest)) {
        res.setHeader("Cache-Control", "no-store");
        res.status(404).type("text").send("Not found");
        return;
      }
      const q = req.url.indexOf("?");
      req.url = rest + (q === -1 ? "" : req.url.slice(q));
      res.locals.immutableAsset = true;
      next();
      return;
    }
    if (immutablePath(req.path)) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Location", `/v/${assetVersion}${req.path}`);
      res.status(302).end();
      return;
    }
    next();
  });

  const serve = (dir) => express.static(dir, {
    etag: true,
    index: false,
    fallthrough: true,
    setHeaders: staticHeaders,
  });
  app.use("/shared", serve(path.join(root, "shared")));
  app.use("/vendor/three", serve(path.join(root, "node_modules/three")));
  app.use(serve(clientDir));
}
