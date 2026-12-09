import { useEffect, useState } from "react";
import { api, formatDateTime, type Movement } from "../lib/api";

export function Movimentacoes() {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api.movements().then((d) => {
      setMovements(d.movements);
      setTotal(d.total);
    }).catch((e) => setError(e instanceof Error ? e.message : "Erro ao carregar."));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold">Entradas e saídas</h1>
        <p className="text-tinta-soft">
          {total} {total === 1 ? "movimentação" : "movimentações"} registradas. O histórico nunca é
          apagado: é a prova do que entrou e saiu da loja.
        </p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-800">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-pessego bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-creme-deep text-xs uppercase tracking-wide text-tinta-soft">
              <th className="px-4 py-3">Quando</th>
              <th className="px-4 py-3">Produto</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Qtd.</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Por</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id} className="border-b border-creme-deep last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(m.created_at)}</td>
                <td className="px-4 py-3">
                  <span className="font-bold">{m.product_name}</span>{" "}
                  <span className="text-xs text-tinta-soft">{m.product_sku}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${m.type === "in" ? "bg-green-100 text-green-800" : "bg-orange-100 text-orange-800"}`}>
                    {m.type === "in" ? "entrada" : "saída"}
                  </span>
                </td>
                <td className="px-4 py-3 font-bold">{m.type === "in" ? "+" : "−"}{m.quantity}</td>
                <td className="px-4 py-3">{m.reason || "—"}</td>
                <td className="px-4 py-3 text-xs text-tinta-soft">{m.created_by ?? "—"}</td>
              </tr>
            ))}
            {movements.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-tinta-soft">Nenhuma movimentação registrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
