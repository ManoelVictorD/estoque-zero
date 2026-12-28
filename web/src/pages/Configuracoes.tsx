import { useEffect, useState } from "react";
import { api, type Me } from "../lib/api";

export function Configuracoes({ me }: { me: Me }) {
  const [name, setName] = useState(me.tenant?.name ?? "");
  const [whatsapp, setWhatsapp] = useState(me.tenant?.whatsapp_number ?? "");
  const [alertsEnabled, setAlertsEnabled] = useState(me.tenant?.alerts_enabled ?? true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [audit, setAudit] = useState<Record<string, unknown>[]>([]);
  const [exported, setExported] = useState("");

  useEffect(() => {
    api.auditLog().then((d) => setAudit(d.entries)).catch(() => { /* Trilha indisponivel nao bloqueia salvar as configuracoes; a lista fica vazia nesta visita. */ });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.settings({
        name,
        whatsappNumber: whatsapp.trim() === "" ? null : whatsapp.trim(),
        alertsEnabled,
      });
      setNotice("Configurações salvas.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  };

  const doExport = async () => {
    try {
      const data = await api.exportAccount();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `estoque-zero-export-${me.tenant?.slug ?? "loja"}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExported("Exportação baixada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível exportar.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Configurações da loja</h1>
        <p className="text-tinta-soft">
          O número de WhatsApp é o destino dos alertas de estoque mínimo. Sem ele, o alerta só
          aparece no painel, a venda continua sendo perdida em silêncio.
        </p>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">{notice}</p>}

      <form onSubmit={save} className="max-w-xl space-y-4 rounded-2xl border border-pessego bg-white p-5 shadow-sm">
        <label className="block">
          <span className="text-sm font-bold">Nome da loja</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required
            className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" />
        </label>
        <label className="block">
          <span className="text-sm font-bold">WhatsApp para alertas (formato E.164)</span>
          <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)}
            className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa"
            placeholder="+5511999999999" />
          <span className="text-xs text-tinta-soft">
            O número do dono ou do responsável pelo estoque. O envio usa a WhatsApp Cloud API
            (caminho oficial da Meta), veja docs/whatsapp.md. Na demo, o provedor é "log" e
            nada é enviado de verdade.
          </span>
        </label>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={alertsEnabled} onChange={(e) => setAlertsEnabled(e.target.checked)} />
          Alertas de estoque mínimo ativos
        </label>
        <button type="submit" className="rounded-xl bg-brasa px-4 py-2 font-bold text-white hover:bg-brasa-deep">
          Salvar configurações
        </button>
      </form>

      <section className="max-w-xl rounded-2xl border border-pessego bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-bold">Seus dados (LGPD)</h2>
        <p className="text-sm text-tinta-soft">
          Você pode exportar tudo o que a loja tem aqui, produtos, movimentações e alertas, ou
          apagar a conta inteira. A exclusão é imediata e apaga a loja, os usuários e o histórico.
        </p>
        <div className="mt-3 flex gap-2">
          <button onClick={doExport} className="rounded-xl border border-brasa px-4 py-2 font-bold text-brasa">
            Exportar meus dados (JSON)
          </button>
        </div>
        {exported && <p role="status" className="mt-2 text-sm font-semibold text-green-800">{exported}</p>}
      </section>

      <section className="rounded-2xl border border-pessego bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-bold">Trilha de auditoria</h2>
        <p className="text-sm text-tinta-soft">Quem fez o quê, e quando. A trilha é só de acréscimo, ninguém edita nem apaga.</p>
        <ul className="mt-3 divide-y divide-creme-deep text-sm">
          {audit.slice(0, 20).map((e) => (
            <li key={String(e.id)} className="py-1.5">
              <span className="font-bold">{String(e.action)}</span>{" "}
              <span className="text-tinta-soft">{String(e.resource)}</span>{" "}
              <span className="text-xs text-tinta-soft">por {String(e.actor)} · {new Date(String(e.created_at)).toLocaleString("pt-BR")}</span>
            </li>
          ))}
          {audit.length === 0 && <li className="py-2 text-tinta-soft">Nenhum registro ainda.</li>}
        </ul>
      </section>
    </div>
  );
}
