/**
 * Limitacao adaptativa no cliente da WhatsApp Cloud API (baseline
 * A183, ESP-10; Google SRE Book, Handling Overload, Per-Customer
 * Limits).
 *
 * A Cloud API tem cota por numero e recusa por sobrecarga. Quando o
 * estoque de muitos produtos cai junto, insistir em cada alerta piora
 * a recusa e pode derrubar a qualidade do numero da loja. O cliente
 * conta envios tentados e aceitos numa janela declarada de 60 segundos
 * e recusa localmente, sem chegar a rede, a fracao dada por
 * 1 - max(0, (aceitos - K x recusados) / (tentados + 1)), K igual a 2.
 * O alerta recusado localmente continua na outbox e o dispatcher tenta
 * de novo depois, sem duplicar o aviso ao dono.
 */
export interface OpcoesEnvio {
  janelaMs?: number;
  k?: number;
  agora?: () => number;
  sorteio?: () => number;
}

export class LimitacaoEnvioWhatsApp {
  private tentados = 0;
  private aceitos = 0;
  private inicioJanela: number;
  private readonly janelaMs: number;
  private readonly k: number;
  private readonly agora: () => number;
  private readonly sorteio: () => number;

  constructor(opcoes: OpcoesEnvio = {}) {
    this.janelaMs = opcoes.janelaMs ?? 60_000;
    this.k = opcoes.k ?? 2;
    this.agora = opcoes.agora ?? (() => Date.now());
    this.sorteio = opcoes.sorteio ?? (() => Math.random());
    this.inicioJanela = this.agora();
  }

  private rolarJanela(): void {
    const t = this.agora();
    if (t - this.inicioJanela >= this.janelaMs) {
      this.tentados = 0;
      this.aceitos = 0;
      this.inicioJanela = t;
    }
  }

  probabilidadeAceitar(): number {
    this.rolarJanela();
    if (this.tentados === 0) return 1;
    const recusados = this.tentados - this.aceitos;
    const p = (this.aceitos - this.k * recusados) / (this.tentados + 1);
    return Math.min(1, Math.max(0, p));
  }

  permitirEnvio(): boolean {
    const p = this.probabilidadeAceitar();
    this.tentados += 1;
    return this.sorteio() < p;
  }

  registrarAceito(): void {
    this.rolarJanela();
    this.aceitos += 1;
  }

  registrarRecusado(): void {
    this.rolarJanela();
  }
}
