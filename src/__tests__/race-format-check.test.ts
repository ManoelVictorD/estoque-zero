// Regressao CodeQL js/file-system-race (CWE-367) alerta #16: format-check
// conferia statSync(caminho) e depois lia readFileSync(caminho) (TOCTOU).
// Correcao: openSync + fstatSync(fd) + readFileSync(fd), fd em finally.
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = resolve('scripts/format-check.mjs');
function rodar(cwd: string) {
  return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
}

describe('format-check sem race de sistema de arquivos', () => {
  it('aprova arvore limpa, inclusive arquivo via link simbolico', () => {
    const dir = mkdtempSync(join(tmpdir(), 'format-race-'));
    try {
      writeFileSync(join(dir, 'ok.md'), 'linha limpa\n');
      symlinkSync(join(dir, 'ok.md'), join(dir, 'link.md'));
      const r = rodar(dir);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('format ok: 2 arquivos');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('reprova espaco no fim de linha (gate nao enfraquecido)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'format-race-'));
    try {
      writeFileSync(join(dir, 'ruim.md'), 'espaco no fim \n');
      const r = rodar(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('espaco no fim');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('reprova arquivo sem quebra de linha final', () => {
    const dir = mkdtempSync(join(tmpdir(), 'format-race-'));
    try {
      writeFileSync(join(dir, 'sem-quebra.md'), 'sem quebra');
      expect(rodar(dir).status).toBe(1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('scripts/format-check.mjs le por descritor, sem stat/exists por caminho', () => {
    const fonte = readFileSync('scripts/format-check.mjs', 'utf8');
    expect(fonte).toContain('openSync');
    expect(fonte).toContain('fstatSync(fd)');
    expect(fonte).toContain('readFileSync(fd');
    expect(fonte).not.toMatch(/(?<![A-Za-z])statSync\(|existsSync\(/);
  });
  it('scripts/lint-real.mjs le por descritor, sem stat/exists por caminho', () => {
    const fonte = readFileSync('scripts/lint-real.mjs', 'utf8');
    expect(fonte).toContain('openSync');
    expect(fonte).toContain('fstatSync(fd)');
    expect(fonte).toContain('readFileSync(fd');
    expect(fonte).not.toMatch(/(?<![A-Za-z])statSync\(|existsSync\(/);
  });
});
