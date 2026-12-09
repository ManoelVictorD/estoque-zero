import { useEffect, useState } from "react";
import { api, formatDateTime, type Alert } from "../lib/api";

export function Alertas() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [status, setStatus] = useState("active");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async (s: string) => {
    try {
      const data = await api.alerts(s);
      setAlerts(data.alerts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar.");
    }
  };

  useEffect(() => {
    load(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const resolve = async (id: string) => {
    setError("");
    try {
      await api.resolveAlert(id);
      setNotice("Alerta marcado como resolvido.");
      await load(status);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível resolver.");
    }
  };

  const resend = async (id: string) => {
    setError("");
    try {
      await api.resendAlert(id);
      setNotice("Alerta reenviado para o WhatsApp da loja.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível reenviar.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold">Alertas de estoque mínimo</h1>
        <p className="text-tinta-soft">
          Quando um produto chega ao mínimo (ou abaixo), o alerta nasce aqui e o aviso vai para o
          WhatsApp configurado. Ao repor acima do mínimo, o alerta se resolve sozinho.
        </p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">{notice}</p>}
      <div className="flex gap-2">
        {["active", "resolved"].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-full px-3 py-2 text-sm font-bold ${status === s ? "bg-brasa text-white" : "border border-pessego bg-white"}`}
          >
            {s === "active" ? "Ativos" : "Resolvidos"}
          </button>
        ))}
      </div>
      <ul className="space-y-3">
        {alerts.map((a) => (
          <li key={a.id} className="rounded-2xl border border-pessego bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{a.product_name} <span className="text-xs font-normal text-tinta-soft">({a.product_sku})</span></p>
                <p className="text-sm text-tinta-soft">
                  Estoque no gatilho: {a.stock_at_trigger} un. · mínimo: {a.threshold} un. ·
                  criado em {formatDateTime(a.created_at)}
                  {a.notified_at ? ` · avisado no WhatsApp em ${formatDateTime(a.notified_at)}` : " · ainda não avisado"}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${a.status === "active" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
                {a.status === "active" ? "ativo" : "resolvido"}
              </span>
              {a.status === "active" && (
                <>
                  <button onClick={() => resend(a.id)} className="rounded-full border border-brasa px-3 py-1 text-xs font-bold text-brasa">Reenviar WhatsApp</button>
                  <button onClick={() => resolve(a.id)} className="rounded-full bg-brasa px-3 py-1 text-xs font-bold text-white">Marcar resolvido</button>
                </>
              )}
            </div>
          </li>
        ))}
        {alerts.length === 0 && (
          <li className="rounded-2xl border border-pessego bg-white p-6 text-center text-tinta-soft">
            Nenhum alerta {status === "active" ? "ativo" : "resolvido"}.
          </li>
        )}
      </ul>
    </div>
  );
}
