import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, brl, formatDateTime, formatDay, type DashboardData } from "../lib/api";
import { StatCard, StockBar, StatusChip } from "../components/Layout";

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.dashboard().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Erro ao carregar."));
  }, []);

  if (error) return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-800">{error}</p>;
  if (!data) return <p role="status" aria-busy="true" className="text-tinta-soft">Carregando o painel…</p>;

  const { stats, lowStock, outOfStock, recentMovements, perDay } = data;
  const maxDay = Math.max(1, ...perDay.map((d) => Math.max(d.entradas, d.saidas)));
  const critical = [...outOfStock, ...lowStock.filter((p) => !outOfStock.some((o) => o.id === p.id))];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Como está a sua prateleira hoje?</h1>
        <p className="text-tinta-soft">
          {stats.activeAlerts > 0
            ? `${stats.activeAlerts} ${stats.activeAlerts === 1 ? "produto precisa" : "produtos precisam"} de reposição agora — o alerta já foi para o seu WhatsApp.`
            : "Nenhum produto abaixo do mínimo. Quando algum cair, o alerta chega no seu WhatsApp."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Produtos" value={String(stats.totalProducts)} hint="cadastrados na loja" />
        <StatCard label="Abaixo do mínimo" value={String(stats.lowStock)} hint="precisam de reposição" accent={stats.lowStock > 0} />
        <StatCard label="Zerados" value={String(stats.outOfStock)} hint="venda perdida a cada minuto" accent={stats.outOfStock > 0} />
        <StatCard label="Valor em estoque" value={brl(stats.stockValueCents)} hint={`${stats.movementsToday} movimentações hoje`} />
      </div>

      {critical.length > 0 && (
        <section className="rounded-2xl border-2 border-alerta bg-pessego-soft p-4">
          <h2 className="font-display text-xl font-bold text-alerta">Repor agora — abaixo do mínimo</h2>
          <p className="text-sm text-tinta-soft">Estes produtos estão no nível de alerta. Cada dia sem repor é venda perdida.</p>
          <ul className="mt-3 divide-y divide-pessego">
            {critical.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-xs text-tinta-soft">{p.sku} · {brl(p.price_cents)} cada</p>
                </div>
                <StockBar stock={p.stock} min={p.min_stock} />
                <StatusChip stock={p.stock} min={p.min_stock} />
                <Link to="/produtos" className="rounded-full bg-brasa px-3 py-1 text-sm font-bold text-white">
                  Ver produto
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-pessego bg-white p-4 shadow-sm">
          <h2 className="font-display text-xl font-bold">Últimos 7 dias — entradas × saídas</h2>
          <p className="text-xs text-tinta-soft">Quantidade de unidades por dia.</p>
          <div className="mt-4 flex h-40 items-end gap-2">
            {perDay.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-32 w-full items-end justify-center gap-1">
                  <div
                    className="w-4 rounded-t bg-ok"
                    style={{ height: `${Math.max((d.entradas / maxDay) * 100, d.entradas > 0 ? 4 : 0)}%` }}
                    title={`Entradas: ${d.entradas}`}
                  />
                  <div
                    className="w-4 rounded-t bg-brasa"
                    style={{ height: `${Math.max((d.saidas / maxDay) * 100, d.saidas > 0 ? 4 : 0)}%` }}
                    title={`Saídas: ${d.saidas}`}
                  />
                </div>
                <span className="text-[11px] text-tinta-soft">{formatDay(d.day)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-tinta-soft">
            <span className="font-bold text-ok">■ Entradas</span> ·{" "}
            <span className="font-bold text-brasa">■ Saídas</span>
          </p>
        </section>

        <section className="rounded-2xl border border-pessego bg-white p-4 shadow-sm">
          <h2 className="font-display text-xl font-bold">Movimentações recentes</h2>
          {recentMovements.length === 0 ? (
            <p className="mt-2 text-sm text-tinta-soft">
              Nenhuma movimentação ainda. Registre uma entrada ou saída na página de Produtos.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-creme-deep">
              {recentMovements.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      m.type === "in" ? "bg-green-100 text-green-800" : "bg-orange-100 text-orange-800"
                    }`}
                  >
                    {m.type === "in" ? "entrada" : "saída"}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <strong>{m.product_name}</strong> · {m.quantity} un.
                    {m.reason ? ` — ${m.reason}` : ""}
                  </span>
                  <span className="text-xs text-tinta-soft">{formatDateTime(m.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link to="/movimentacoes" className="mt-3 inline-block text-sm font-bold text-brasa underline">
            Ver todas as movimentações →
          </Link>
        </section>
      </div>
    </div>
  );
}
