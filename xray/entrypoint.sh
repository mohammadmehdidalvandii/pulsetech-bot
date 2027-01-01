#!/bin/sh
set -e

node -e '
const fs = require("fs");
const linksFile = process.env.XRAY_LINKS_FILE || "/etc/xray/links.txt";
const loglevel = process.env.XRAY_LOG_LEVEL || "warning";
const probeURL = process.env.XRAY_PROBE_URL || "https://www.google.com/generate_204";
const probeInterval = process.env.XRAY_PROBE_INTERVAL || "30s";

let rawLines = [];

if (fs.existsSync(linksFile)) {
  rawLines = fs.readFileSync(linksFile, "utf8").split(/\r?\n/);
  console.log(`📄 Reading links from ${linksFile}`);
} else {
  const envInput = (process.env.XRAY_LINKS || process.env.XRAY_LINK || "").trim();
  rawLines = envInput.split(/[\n,]+/);
  console.log("ℹ️ links.txt not found, falling back to XRAY_LINKS / XRAY_LINK env.");
}

const links = rawLines
  .map((s) => s.trim())
  .filter((s) => s && !s.startsWith("#"));

if (links.length === 0) {
  console.error("❌ No active VPN links found!");
  process.exit(1);
}

function parseLink(link, tag) {
  try {
    if (link.startsWith("vless://")) {
      const url = new URL(link);
      const uuid = decodeURIComponent(url.username);
      const address = url.hostname;
      const port = Number(url.port) || 443;
      const params = url.searchParams;

      const network = params.get("type") || "tcp";
      const security = params.get("security") || "none";
      const sni = params.get("sni") || params.get("peer") || address;
      const fp = params.get("fp") || "chrome";
      const pbk = params.get("pbk") || "";
      const sid = params.get("sid") || "";
      const spx = params.get("spx") || "";
      const flow = params.get("flow") || "";
      const encryption = params.get("encryption") || "none";
      const alpn = params.get("alpn")
        ? params.get("alpn").split(",").map((s) => s.trim()).filter(Boolean)
        : undefined;
      const allowInsecure =
        params.get("allowInsecure") === "1" || params.get("allowInsecure") === "true";
      const path = decodeURIComponent(params.get("path") || "/");
      const host = params.get("host") || sni;
      const serviceName = params.get("serviceName") || "";
      const mode = params.get("mode") || "auto";

      const streamSettings = { network, security };

      if (security === "tls") {
        streamSettings.tlsSettings = { serverName: sni, fingerprint: fp };
        if (alpn && alpn.length) streamSettings.tlsSettings.alpn = alpn;
        if (allowInsecure) streamSettings.tlsSettings.allowInsecure = true;
      } else if (security === "reality") {
        streamSettings.realitySettings = {
          serverName: sni,
          fingerprint: fp,
          publicKey: pbk,
          shortId: sid,
        };
        if (spx) streamSettings.realitySettings.spiderX = spx;
      }

      if (network === "ws") {
        streamSettings.wsSettings = { path, headers: { Host: host } };
      } else if (network === "grpc") {
        streamSettings.grpcSettings = { serviceName };
      } else if (network === "httpupgrade") {
        streamSettings.httpupgradeSettings = { path, host };
      } else if (network === "xhttp" || network === "splithttp") {
        streamSettings.network = "xhttp";
        streamSettings.xhttpSettings = { path, host, mode };
      }

      const user = { id: uuid, encryption };
      if (flow) user.flow = flow;

      return {
        tag,
        protocol: "vless",
        settings: { vnext: [{ address, port, users: [user] }] },
        streamSettings,
      };
    }

    if (link.startsWith("vmess://")) {
      const raw = JSON.parse(Buffer.from(link.slice(8), "base64").toString("utf8"));
      const network = raw.net || "tcp";
      const security = raw.tls || "none";
      const streamSettings = { network, security };

      if (security === "tls") {
        streamSettings.tlsSettings = { serverName: raw.sni || raw.host || raw.add };
        if (raw.fp) streamSettings.tlsSettings.fingerprint = raw.fp;
        if (raw.alpn) {
          streamSettings.tlsSettings.alpn = raw.alpn.split(",").map((s) => s.trim()).filter(Boolean);
        }
      }

      if (network === "ws") {
        streamSettings.wsSettings = {
          path: raw.path || "/",
          headers: raw.host ? { Host: raw.host } : {},
        };
      } else if (network === "grpc") {
        streamSettings.grpcSettings = { serviceName: raw.path || "" };
      } else if (network === "xhttp" || network === "splithttp") {
        streamSettings.network = "xhttp";
        streamSettings.xhttpSettings = {
          path: raw.path || "/",
          host: raw.host || raw.add,
          mode: "auto",
        };
      }

      return {
        tag,
        protocol: "vmess",
        settings: {
          vnext: [{
            address: raw.add,
            port: Number(raw.port),
            users: [{ id: raw.id, alterId: Number(raw.aid || 0), security: "auto" }],
          }],
        },
        streamSettings,
      };
    }

    console.warn(`⚠️ Skipping unsupported format for ${tag}`);
    return null;
  } catch (err) {
    console.warn(`⚠️ Failed to parse ${tag}: ${err.message}`);
    return null;
  }
}

const proxyOutbounds = links
  .map((link, index) => parseLink(link, `proxy-${index + 1}`))
  .filter(Boolean);

if (proxyOutbounds.length === 0) {
  console.error("❌ No valid outbounds could be parsed.");
  process.exit(1);
}

const config = {
  log: { loglevel },
  inbounds: [{
    tag: "http-in",
    port: 10809,
    listen: "0.0.0.0",
    protocol: "http",
    settings: { allowTransparent: false },
  }],
  outbounds: [
    ...proxyOutbounds,
    { protocol: "freedom", tag: "direct" },
  ],
};

if (proxyOutbounds.length > 1) {
  config.observatory = {
    subjectSelector: ["proxy-"],
    probeURL,
    probeInterval,
    enableConcurrency: true,
  };
  config.routing = {
    domainStrategy: "AsIs",
    balancers: [{
      tag: "auto-failover",
      selector: ["proxy-"],
      strategy: { type: "leastPing" },
    }],
    rules: [{
      type: "field",
      inboundTag: ["http-in"],
      balancerTag: "auto-failover",
    }],
  };
}

fs.writeFileSync("/tmp/xray-config.json", JSON.stringify(config, null, 2));
console.log(
  `✅ Xray config generated: ${proxyOutbounds.length} server(s), ` +
  `failover=${proxyOutbounds.length > 1 ? "ON" : "OFF"}, loglevel=${loglevel}`
);
'

exec xray run -c /tmp/xray-config.json