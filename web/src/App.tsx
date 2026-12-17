import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api, type Me } from "./lib/api";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Produtos } from "./pages/Produtos";
import { Movimentacoes } from "./pages/Movimentacoes";
import { Alertas } from "./pages/Alertas";
import { Configuracoes } from "./pages/Configuracoes";

function Shell() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.me().then((m) => setMe(m.user ? m : null)).catch(() => setMe(null)).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p role="status" aria-busy="true" className="text-tinta-soft">Carregando…</p>
      </div>
    );
  }
  if (!me) return <Navigate to="/login" replace />;

  return (
    <Layout me={me}>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="produtos" element={<Produtos />} />
        <Route path="movimentacoes" element={<Movimentacoes />} />
        <Route path="alertas" element={<Alertas />} />
        <Route path="configuracoes" element={<Configuracoes me={me} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<Shell />} />
      </Routes>
    </BrowserRouter>
  );
}
