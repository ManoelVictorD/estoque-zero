import { useEffect, useState } from "react";
import { api, brl, type Product } from "../lib/api";
import { StatusChip, StockBar } from "../components/Layout";

type FormState = {
  sku: string;
  name: string;
  unit: string;
  category: string;
  price: string;
  stock: string;
  minStock: string;
};

const emptyForm: FormState = {
  sku: "",
  name: "",
  unit: "un",
  category: "",
  price: "",
  stock: "0",
  minStock: "0",
};

export function Produtos() {
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [moveFor, setMoveFor] = useState<Product | null>(null);
  const [moveType, setMoveType] = useState<"in" | "out">("out");
  const [moveQty, setMoveQty] = useState("1");
  const [moveReason, setMoveReason] = useState("");

  const load = async () => {
    try {
      const data = await api.products({ q: q || undefined, status });
      setProducts(data.products);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar.");
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const submitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const priceCents = Math.round(Number(form.price.replace(",", ".")) * 100) || 0;
      await api.createProduct({
        sku: form.sku || undefined,
        name: form.name,
        unit: form.unit,
        category: form.category || null,
        priceCents,
        stock: Number(form.stock),
        minStock: Number(form.minStock),
      });
      setForm(emptyForm);
      setShowForm(false);
      setNotice("Produto criado.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível criar o produto.");
    }
  };

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveFor) return;
    setError("");
    setNotice("");
    try {
      const res = await api.createMovement({
        productId: moveFor.id,
        type: moveType,
        quantity: Number(moveQty),
        reason: moveReason,
      });
      setNotice(
        `${moveType === "in" ? "Entrada" : "Saída"} registrada. Saldo de ${res.product.name}: ${res.product.stock} ${res.product.unit}.`,
      );
      setMoveFor(null);
      setMoveQty("1");
      setMoveReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível registrar.");
    }
  };

  const remove = async (p: Product) => {
    if (!window.confirm(`Excluir ${p.name}? Produtos com movimentação não podem ser excluídos.`)) return;
    setError("");
    try {
      await api.deleteProduct(p.id);
      setNotice("Produto excluído.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Produtos</h1>
          <p className="text-tinta-soft">{total} {total === 1 ? "produto" : "produtos"} na loja.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="rounded-xl bg-brasa px-4 py-2 font-bold text-white hover:bg-brasa-deep"
        >
          {showForm ? "Fechar" : "+ Novo produto"}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800">{notice}</p>}

      {showForm && (
        <form onSubmit={submitProduct} className="grid gap-3 rounded-2xl border border-pessego bg-white p-4 shadow-sm md:grid-cols-3">
          <label className="block">
            <span className="text-sm font-bold">Nome *</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" placeholder="Arroz branco 5 kg" />
          </label>
          <label className="block">
            <span className="text-sm font-bold">SKU (opcional — gerado se vazio)</span>
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })}
              className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" placeholder="ARZ-001" />
          </label>
          <label className="block">
            <span className="text-sm font-bold">Categoria</span>
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" placeholder="Mercearia" />
          </label>
          <label className="block">
            <span className="text-sm font-bold">Unidade</span>
            <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" />
          </label>
          <label className="block">
            <span className="text-sm font-bold">Preço de venda (R$)</span>
            <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}
              inputMode="decimal" className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" placeholder="24,90" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-bold">Estoque inicial</span>
              <input type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" />
            </label>
            <label className="block">
              <span className="text-sm font-bold">Estoque mínimo *</span>
              <input type="number" min={0} value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none focus:border-brasa" />
            </label>
          </div>
          <p className="text-xs text-tinta-soft md:col-span-3">
            O estoque mínimo é o gatilho do alerta: quando o saldo chega nele (ou abaixo), o
            WhatsApp da loja recebe o aviso. Um produto criado já abaixo do mínimo já nasce com alerta.
          </p>
          <button type="submit" className="rounded-xl bg-brasa px-4 py-2 font-bold text-white hover:bg-brasa-deep md:col-span-3">
            Criar produto
          </button>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load()}
          placeholder="Buscar por nome ou SKU…"
          className="min-w-56 flex-1 rounded-xl border border-pessego bg-white px-3 py-2 outline-none focus:border-brasa"
        />
        <button onClick={load} className="rounded-xl border border-brasa px-4 py-2 font-bold text-brasa">Buscar</button>
        {["all", "ok", "low", "out"].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-full px-3 py-2 text-sm font-bold ${status === s ? "bg-brasa text-white" : "border border-pessego bg-white text-tinta"}`}
          >
            {s === "all" ? "Todos" : s === "ok" ? "Em dia" : s === "low" ? "Abaixo do mínimo" : "Zerados"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-pessego bg-white shadow-sm">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-creme-deep text-xs uppercase tracking-wide text-tinta-soft">
              <th className="px-4 py-3">Produto</th>
              <th className="px-4 py-3">Preço</th>
              <th className="px-4 py-3">Estoque</th>
              <th className="px-4 py-3">Situação</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-creme-deep last:border-0">
                <td className="px-4 py-3">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-xs text-tinta-soft">{p.sku}{p.category ? ` · ${p.category}` : ""}</p>
                </td>
                <td className="px-4 py-3">{brl(p.price_cents)}</td>
                <td className="px-4 py-3"><StockBar stock={p.stock} min={p.min_stock} /></td>
                <td className="px-4 py-3"><StatusChip stock={p.stock} min={p.min_stock} /></td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => { setMoveFor(p); setMoveType("out"); }} className="rounded-full bg-brasa px-3 py-1 text-xs font-bold text-white">Vender / saída</button>
                    <button onClick={() => { setMoveFor(p); setMoveType("in"); }} className="rounded-full border border-brasa px-3 py-1 text-xs font-bold text-brasa">Entrada</button>
                    <button onClick={() => remove(p)} className="rounded-full border border-red-300 px-3 py-1 text-xs font-bold text-red-700">Excluir</button>
                  </div>
                </td>
              </tr>
            ))}
            {products.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-tinta-soft">Nenhum produto encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {moveFor && (
        <form onSubmit={submitMovement} className="rounded-2xl border-2 border-brasa bg-white p-4 shadow-sm">
          <h2 className="font-display text-xl font-bold">
            {moveType === "out" ? "Saída" : "Entrada"} — {moveFor.name}
          </h2>
          <p className="text-sm text-tinta-soft">Saldo atual: {moveFor.stock} {moveFor.unit} · mínimo: {moveFor.min_stock}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <label className="block">
              <span className="text-sm font-bold">Tipo</span>
              <select value={moveType} onChange={(e) => setMoveType(e.target.value as "in" | "out")}
                className="mt-1 rounded-xl border border-pessego bg-creme px-3 py-2 outline-none">
                <option value="out">Saída (venda, perda, uso)</option>
                <option value="in">Entrada (compra, devolução)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-bold">Quantidade</span>
              <input type="number" min={1} max={100000} value={moveQty} onChange={(e) => setMoveQty(e.target.value)}
                className="mt-1 w-32 rounded-xl border border-pessego bg-creme px-3 py-2 outline-none" />
            </label>
            <label className="block flex-1">
              <span className="text-sm font-bold">Motivo</span>
              <input value={moveReason} onChange={(e) => setMoveReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2 outline-none" placeholder="venda no balcão" />
            </label>
            <button type="submit" className="self-end rounded-xl bg-brasa px-4 py-2 font-bold text-white">Registrar</button>
            <button type="button" onClick={() => setMoveFor(null)} className="self-end rounded-xl border border-pessego px-4 py-2 font-bold">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
