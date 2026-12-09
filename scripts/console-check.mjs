// scripts/console-check.mjs — Regra 24 / baseline A39: console do navegador
// TOTALMENTE silencioso (zero mensagens de qualquer nível).
//
// Uso: npm run console-check [url]
//   1. sobe o servidor em modo demo (ou aponte para um já rodando);
//   2. abre o painel no chromium_headless_shell que já está no cache
//      (~/.cache/ms-playwright) via CDP, usando SÓ o WebSocket nativo do
//      Node 24 — sem baixar navegador e sem dependência de Playwright;
//   3. coleta TODAS as mensagens de console + exceções em todas as telas
//      (login, painel, produtos, movimentações, alertas, configurações) e
//      imprime o total. Saída 0 = PASS; > 0 = FAIL.
import { execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3000";
const PORT = 9333;

// Prepara dados de demonstração no servidor (cadastro público precisa estar
// ligado no servidor de teste — ALLOW_PUBLIC_SIGNUP=true): cria a loja,
// entra, cadastra um produto já abaixo do mínimo e registra uma venda, para
// que todas as telas renderizem com conteúdo real.
async function prepareData() {
  const json = (url, body) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  await json(`${BASE}/api/auth/signup`, {
    storeName: "Mercado Exemplo",
    slug: "mercado-exemplo",
    email: "dono@mercado-exemplo.local",
    password: "SenhaDemo12345!",
  });
  const login = await json(`${BASE}/api/auth/login`, {
    email: "dono@mercado-exemplo.local",
    password: "SenhaDemo12345!",
  });
  const setCookie = login.headers.get("set-cookie") ?? "";
  const token = setCookie.split(";")[0].split("=")[1];
  if (!token) throw new Error("login de teste falhou");
  const authed = (url, body) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `estoquezero_session=${token}` },
      body: JSON.stringify(body),
    });
  const created = await authed(`${BASE}/api/products`, {
    sku: "ARZ-001",
    name: "Arroz branco 5 kg",
    unit: "pct",
    category: "Mercearia",
    priceCents: 2490,
    stock: 8,
    minStock: 10,
  });
  const product = (await created.json()).product;
  if (product) {
    await authed(`${BASE}/api/movements`, {
      productId: product.id,
      type: "out",
      quantity: 2,
      reason: "venda no balcão",
    });
  }
  return token;
}

function findHeadlessShell() {
  const dir = path.join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(dir)) return null;
  const entries = execSync(`ls -d ${dir}/chromium_headless_shell-*`, { encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean)
    .sort();
  for (const entry of entries.reverse()) {
    const exe = path.join(entry, "chrome-headless-shell-linux64", "chrome-headless-shell");
    if (existsSync(exe)) return exe;
  }
  return null;
}

const executablePath = findHeadlessShell();
if (!executablePath) {
  console.error("chromium_headless_shell não encontrado em ~/.cache/ms-playwright");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sobe o headless shell com CDP.
const chrome = spawn(executablePath, [
  `--remote-debugging-port=${PORT}`,
  "--no-sandbox",
  "--headless",
  "about:blank",
], { stdio: "ignore" });

const messages = [];
let ws = null;
let msgId = 0;
const pending = new Map();

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function waitForWsUrl() {
  for (let i = 0; i < 50; i++) {
    try {
      // O endpoint CDP do Chrome headless só existe em HTTP no loopback
      // (127.0.0.1); não é uma requisição a serviço externo nem a dado de
      // usuário. O alvo é sempre local e nunca vem de entrada externa.
      // nosemgrep (fetch http só para o CDP local; ver comentário acima)
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) {
        const data = await res.json();
        return data.webSocketDebuggerUrl;
      }
    } catch {
      // ainda subindo
    }
    await sleep(200);
  }
  throw new Error("CDP não respondeu.");
}

try {
  const sessionToken = await prepareData();
  const wsUrl = await waitForWsUrl();
  ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id).resolve(data.result);
      pending.delete(data.id);
      return;
    }
    if (data.method === "Runtime.consoleAPICalled") {
      const args = (data.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ");
      messages.push(`[console:${data.params.type}] ${args}`);
    } else if (data.method === "Runtime.exceptionThrown") {
      messages.push(`[exception] ${data.params.exceptionDetails?.text ?? ""} ${data.params.exceptionDetails?.exception?.description ?? ""}`);
    } else if (data.method === "Log.entryAdded") {
      const e = data.params.entry;
      messages.push(`[log:${e.level}] ${e.text} ${e.url ?? ""}`);
    } else if (data.method === "Network.loadingFailed") {
      messages.push(`[network-failed] ${data.params.errorText}`);
    }
  };

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const sendTo = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  await sendTo("Runtime.enable");
  await sendTo("Log.enable");
  await sendTo("Page.enable");
  await sendTo("Network.enable");
  // Sessão autenticada no navegador (o cookie é HttpOnly — só via CDP).
  await sendTo("Network.setCookie", {
    name: "estoquezero_session",
    value: sessionToken,
    domain: "localhost",
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
  });

  const routes = ["/login", "/", "/produtos", "/movimentacoes", "/alertas", "/configuracoes"];
  for (const route of routes) {
    await sendTo("Page.navigate", { url: `${BASE}${route}` });
    await sleep(1500);
  }

  console.log(`Console check — ${BASE}`);
  console.log(`Rotas visitadas: ${routes.length}`);
  console.log(`Mensagens de console/erros: ${messages.length}`);
  for (const m of messages) {
    // Mensagens vêm do console do navegador (conteúdo não confiável):
    // quebrar CR/LF para não permitir injeção de linhas no log.
    console.log(`  ${String(m).replace(/[\r\n]/g, " ")}`);
  }
  if (messages.length > 0) {
    console.log("RESULTADO: FAIL — console não está silencioso.");
    process.exitCode = 1;
  } else {
    console.log("RESULTADO: PASS — console totalmente silencioso (0 mensagens).");
  }
} finally {
  try {
    ws?.close();
  } catch {
    // ignore
  }
  chrome.kill("SIGTERM");
}
