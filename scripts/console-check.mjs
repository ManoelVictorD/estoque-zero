// scripts/console-check.mjs — Regra 24 / baseline A39: console do navegador
// TOTALMENTE silencioso (zero mensagens de qualquer nível).
//
// Uso: npm run console-check [url] [--chrome /caminho/do/chrome]
//   1. sobe o servidor em modo demo (ou aponte para um já rodando);
//   2. abre o painel no Chrome/Chromium pré-instalado do ambiente (ou no
//      chromium_headless_shell do cache ~/.cache/ms-playwright, como
//      reserva) via CDP, usando SÓ o WebSocket nativo do Node 24 — sem
//      baixar navegador e sem dependência de Playwright;
//   3. coleta TODAS as mensagens de console + exceções em todas as telas
//      (login, painel, produtos, movimentações, alertas, configurações) e
//      imprime o total. Saída 0 = PASS; > 0 = FAIL.
//
// Segurança: o alvo (BASE) é validado por allowlist — só loopback local
// (localhost / 127.0.0.1 / ::1, http:) — e o endpoint CDP do Chrome é
// consultado via node:http direto no loopback 127.0.0.1, nunca via fetch
// para URL http:// (o fetch anterior aqui gerou o alerta Semgrep
// react-insecure-request #6; o Chrome só expõe o CDP em HTTP no loopback,
// então a chamada usa o módulo http do Node com host e porta fixos).
import { execSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { get as httpGet } from "node:http";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
let chromeFlag = null;
let baseArg = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--chrome") chromeFlag = args[++i];
  else if (!args[i].startsWith("--")) baseArg = args[i];
  else throw new Error(`argumento desconhecido: ${args[i]}`);
}
const BASE = baseArg ?? "http://localhost:3000";

// Allowlist do alvo: este script é uma ferramenta de teste local — o
// servidor verificado é sempre o da máquina local. Qualquer outro host
// (inclusive http:// externo) é recusado antes de qualquer requisição.
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
function validateBase(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`URL base inválida: ${raw}`);
  }
  if (url.protocol !== "http:" || !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error(
      `URL base fora da allowlist (só http:// em loopback local): ${raw}`,
    );
  }
  return url.toString().replace(/\/$/, "");
}
const BASE_URL = validateBase(BASE);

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
  await json(`${BASE_URL}/api/auth/signup`, {
    storeName: "Mercado Exemplo",
    slug: "mercado-exemplo",
    email: "dono@mercado-exemplo.local",
    password: "SenhaDemo12345!",
  });
  const login = await json(`${BASE_URL}/api/auth/login`, {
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
  const created = await authed(`${BASE_URL}/api/products`, {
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
    await authed(`${BASE_URL}/api/movements`, {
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
  let entries;
  try {
    entries = execSync(`ls -d ${dir}/chromium_headless_shell-*`, { encoding: "utf8" })
      .trim()
      .split("\n")
      .filter(Boolean)
      .sort();
  } catch {
    return null;
  }
  for (const entry of entries.reverse()) {
    const exe = path.join(entry, "chrome-headless-shell-linux64", "chrome-headless-shell");
    if (existsSync(exe)) return exe;
  }
  return null;
}

// Chrome pré-instalado do ambiente primeiro (é o que existe no runner do
// CI); o chromium_headless_shell do cache do Playwright fica como reserva
// para a máquina local. Nada é instalado: sem Chrome, o script aborta com
// exit 2 e mensagem clara (mesma decisão do radar-vivo, 08/12/2026 — o
// `npm install playwright` travou o sankey-vivo num check de segurança).
function findChrome(explicit) {
  if (explicit) return explicit;
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const name of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]) {
    try {
      const found = execSync(`command -v ${name}`, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      if (found) return found;
    } catch {
      // tenta o próximo nome
    }
  }
  return findHeadlessShell();
}

const executablePath = findChrome(chromeFlag);
if (!executablePath) {
  console.error(
    "nenhum Chrome/Chromium pré-instalado encontrado (procurei CHROME_PATH, " +
      "google-chrome-stable, google-chrome, chromium, chromium-browser e o " +
      "chromium_headless_shell em ~/.cache/ms-playwright)",
  );
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const isHeadlessShell = executablePath.includes("headless-shell");

// Sobe o Chrome com CDP e espera responder de verdade. Fechamento
// auditoria 15/12/2026: no runner o CDP não respondeu em ~10s com porta
// fixa e stderr descartado (falha cega — o servidor tinha subido; quem
// não respondeu foi o navegador). Agora, como no ir-duas-rendas: flags
// de container/runner, porta efêmera lida de DevToolsActivePort (sem
// colisão), stderr capturado para diagnóstico, espera de até 60s por
// tentativa e até 3 tentativas com perfil limpo — sem degradar o check.
async function launchChrome(attempt) {
  const dir = await mkdtemp(path.join(tmpdir(), "estoque-zero-console-check-"));
  const headlessFlag = isHeadlessShell
    ? "--headless"
    : attempt === 2
      ? "--headless"
      : "--headless=new";
  const proc = spawn(
    executablePath,
    [
      headlessFlag,
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--disable-software-rasterizer",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--mute-audio",
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=0",
      `--user-data-dir=${dir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let stderrTail = "";
  proc.stderr.on("data", (chunk) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-4000);
  });
  proc.stdout.on("data", () => {});
  let exitInfo = null;
  proc.on("error", (err) => {
    exitInfo = `erro ao executar: ${err.message}`;
  });
  proc.on("exit", (code, signal) => {
    exitInfo = `saiu com código ${code} sinal ${signal}`;
  });

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (exitInfo) break;
    try {
      const portFile = readFileSync(path.join(dir, "DevToolsActivePort"), "utf8");
      const port = Number.parseInt(portFile.split("\n")[0], 10);
      if (port > 0) {
        const version = await fetchCdpVersion(port);
        if (version.webSocketDebuggerUrl) {
          return { proc, dir, wsUrl: version.webSocketDebuggerUrl };
        }
      }
    } catch {
      // ainda subindo (arquivo de porta ausente ou CDP sem responder)
    }
    await sleep(250);
  }
  proc.kill("SIGKILL");
  await rm(dir, { recursive: true, force: true }).catch(() => { /* Perfil temporario preso nao muda o veredito do console. */ });
  throw new Error(
    `tentativa ${attempt}: Chromium não respondeu no CDP` +
      (exitInfo ? ` (${exitInfo})` : " em 60s") +
      (stderrTail.trim() ? `\nstderr do Chromium:\n${stderrTail.trim()}` : ""),
  );
}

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

// O endpoint CDP do Chrome só existe em HTTP no loopback (127.0.0.1):
// não é requisição a serviço externo nem a dado de usuário — host fixo
// neste arquivo e porta efêmera do próprio navegador lançado acima.
// Usa o módulo http do Node (sem fetch para URL http://).
function fetchCdpVersion(port) {
  return new Promise((resolve, reject) => {
    const req = httpGet(
      { host: "127.0.0.1", port, path: "/json/version" },
      (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          if (res.statusCode !== 200) {
            reject(new Error(`CDP respondeu HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on("error", reject);
    req.setTimeout(2000, () => req.destroy(new Error("timeout no endpoint CDP")));
  });
}

let launched = null;
let lastLaunchError = null;
for (let attempt = 1; attempt <= 3 && !launched; attempt++) {
  try {
    launched = await launchChrome(attempt);
  } catch (err) {
    lastLaunchError = err;
    console.error(err.message);
    if (attempt < 3) await sleep(1000 * attempt);
  }
}
if (!launched) throw lastLaunchError ?? new Error("CDP não respondeu.");
const chrome = launched.proc;
const profileDir = launched.dir;

try {
  const sessionToken = await prepareData();
  const wsUrl = launched.wsUrl;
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
    await sendTo("Page.navigate", { url: `${BASE_URL}${route}` });
    await sleep(1500);
  }

  console.log(`Console check — ${BASE_URL}`);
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
    // Socket ja fechado pelo Chromium: fechar de novo nao muda o veredito.
  }
  chrome.kill("SIGTERM");
  // Mata o Chrome e espera antes de remover o perfil: remover cedo demais
  // dava ENOTEMPTY e o erro da limpeza mascarava o veredito real. A
  // limpeza nunca muda o código de saída: erro aqui é só aviso.
  await sleep(500);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await rm(profileDir, { recursive: true, force: true });
      break;
    } catch (err) {
      if (attempt === 2) {
        console.error(`aviso: não consegui remover o perfil temporário ${profileDir}: ${err.message}`);
      }
      await sleep(300);
    }
  }
}
