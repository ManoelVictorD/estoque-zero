import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { api, type Me } from "../lib/api";

export function Layout({ me, children }: { me: Me; children: ReactNode }) {
  const navigate = useNavigate();
  const links = [
    { to: "/", label: "Painel", end: true },
    { to: "/produtos", label: "Produtos" },
    { to: "/movimentacoes", label: "Entradas e saídas" },
    { to: "/alertas", label: "Alertas" },
    { to: "/configuracoes", label: "Configurações" },
  ];
  return (
    <div className="min-h-screen">
      <header className="border-b-2 border-brasa bg-creme">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-brasa">Estoque Zero</span>
            <span className="hidden text-xs font-semibold uppercase tracking-widest text-tinta-soft sm:inline">
              nunca mais venda perdida
            </span>
          </Link>
          <nav className="ml-auto flex flex-wrap gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `rounded-full px-3 py-1.5 text-sm font-semibold ${
                    isActive ? "bg-brasa text-white" : "text-tinta hover:bg-creme-deep"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 border-l border-pessego pl-3">
            <span className="text-sm">
              <span className="block font-bold leading-tight">{me.tenant?.name ?? "Loja"}</span>
              <span className="block text-xs text-tinta-soft">{me.user?.email}</span>
            </span>
            <button
              className="rounded-full border border-brasa px-3 py-1 text-sm font-semibold text-brasa hover:bg-brasa-soft"
              onClick={async () => {
                await api.logout();
                navigate("/login");
              }}
            >
              Sair
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-6 text-xs text-tinta-soft">
        Estoque Zero — controle de estoque multi-loja com alerta de mínimo no WhatsApp.
        Seus dados ficam na sua loja: nenhuma outra loja vê os seus.
      </footer>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-sm ${
        accent ? "border-alerta bg-pessego-soft" : "border-pessego bg-white"
      }`}
    >
      <p className="text-xs font-bold uppercase tracking-wider text-tinta-soft">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold text-tinta">{value}</p>
      <p className="mt-1 text-xs text-tinta-soft">{hint}</p>
    </div>
  );
}

export function StockBar({ stock, min }: { stock: number; min: number }) {
  const pct = min > 0 ? Math.min(100, Math.round((stock / (min * 2)) * 100)) : 100;
  const color = stock === 0 ? "bg-red-700" : stock <= min ? "bg-alerta" : "bg-ok";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 w-24 overflow-hidden rounded-full bg-creme-deep">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
      <span className="text-sm font-bold">
        {stock} <span className="font-normal text-tinta-soft">/ mín. {min}</span>
      </span>
    </div>
  );
}

export function StatusChip({ stock, min }: { stock: number; min: number }) {
  if (stock === 0)
    return (
      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
        zerado
      </span>
    );
  if (stock <= min)
    return (
      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
        abaixo do mínimo
      </span>
    );
  return (
    <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
      em dia
    </span>
  );
}
