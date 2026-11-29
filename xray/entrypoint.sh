#!/bin/sh
set -e

if [ -z "$XRAY_LINK" ]; then
  echo "❌ XRAY_LINK is not set in environment!"
  exit 1
fi

node -e '
const fs = require("fs");
const link = process.env.XRAY_LINK.trim();

let outbound;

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
  const flow = params.get("flow") || "";
  const path = decodeURIComponent(params.get("path") || "/");
  const host = params.get("host") || sni;
  const serviceName = params.get("serviceName") || "";

  const streamSettings = { network, security };

  if (security === "tls") {
    streamSettings.tlsSettings = { serverName: sni, fingerprint: fp };
  } else if (security === "reality") {
    streamSettings.realitySettings = {
      serverName: sni,
      fingerprint: fp,
      publicKey: pbk,
      shortId: sid,
    };
  }

  if (network === "ws") {
    streamSettings.wsSettings = { path, headers: { Host: host } };
  } else if (network === "grpc") {
    streamSettings.grpcSettings = { serviceName };
  }

  const user = { id: uuid, encryption: "none" };
  if (flow) user.flow = flow;

  outbound = {
    protocol: "vless",
    settings: { vnext: [{ address, port, users: [user] }] },
    streamSettings,
  };
} else if (link.startsWith("vmess://")) {
  const raw = JSON.parse(Buffer.from(link.slice(8), "base64").toString("utf8"));
  const network = raw.net || "tcp";
  const security = raw.tls || "none";
  const streamSettings = { network, security };

  if (security === "tls") {
    streamSettings.tlsSettings = { serverName: raw.sni || raw.host || raw.add };
  }
  if (network === "ws") {
    streamSettings.wsSettings = {
      path: raw.path || "/",
      headers: raw.host ? { Host: raw.host } : {},
    };
  }

  outbound = {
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
} else {
  console.error("❌ Unsupported link format. Use vless:// or vmess://");
  process.exit(1);
}

const config = {
  log: { loglevel: "warning" },
  inbounds: [{
    tag: "http-in",
    port: 10809,
    listen: "0.0.0.0",
    protocol: "http",
    settings: { allowTransparent: false },
  }],
  outbounds: [
    outbound,
    { protocol: "freedom", tag: "direct" },
  ],
};

fs.writeFileSync("/tmp/xray-config.json", JSON.stringify(config, null, 2));
console.log("✅ Xray config generated successfully.");
'

exec xray run -c /tmp/xray-config.json
