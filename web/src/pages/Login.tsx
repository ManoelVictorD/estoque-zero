import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";

export function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.login(email, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="rounded-3xl border-2 border-brasa bg-white p-8 shadow-lg">
          <h1 className="font-display text-4xl font-bold text-brasa">Estoque Zero</h1>
          <p className="mt-2 text-tinta-soft">
            A loja descobre a falta de estoque <strong className="text-tinta">na hora da venda</strong> —
            não na hora da venda perdida.
          </p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block">
              <span className="text-sm font-bold">E-mail</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2.5 outline-none focus:border-brasa"
                placeholder="dono@sualoja.com.br"
                autoComplete="email"
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold">Senha</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-pessego bg-creme px-3 py-2.5 outline-none focus:border-brasa"
                placeholder="Sua senha"
                autoComplete="current-password"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-brasa py-3 font-bold text-white hover:bg-brasa-deep disabled:opacity-60"
            >
              {loading ? "Entrando…" : "Entrar no painel"}
            </button>
          </form>
          <div aria-hidden="true" className="mt-6 space-y-2 border-t border-dashed border-pessego pt-4 text-sm">
            <p className="font-bold text-tinta">Como o alerta chega</p>
            <p className="rounded-xl bg-creme px-3 py-2 text-tinta-soft">
              <strong className="text-brasa">Estoque mínimo:</strong> Café torrado 500g — restam 3 un.
              (mínimo 10). Reponha antes da próxima venda.
            </p>
            <p className="rounded-xl bg-creme px-3 py-2 text-tinta-soft">
              <strong className="text-brasa">WhatsApp da loja:</strong> aviso no ato da baixa,
              sem esperar o fechamento do dia.
            </p>
          </div>
          <p className="mt-4 text-xs text-tinta-soft">
            Demonstração: rode <code>npm run seed</code> para criar a loja de exemplo
            (usuário e senha impressos no log). Em produção, o cadastro público fica
            desligado e a loja é criada pelo administrador.
          </p>
        </div>
      </div>
    </div>
  );
}
