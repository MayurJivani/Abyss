import { describe, it, expect } from 'vitest';
import { roomFrom, knockCode } from './join';

const O = 'https://abyss.futile.studio';
const bytes = (s: string) => new TextEncoder().encode(s);

describe('untrusted join input', () => {
  it('takes a bare code or our own join link', () => {
    expect(roomFrom('krkn', O)).toBe('KRKN');
    expect(roomFrom(`${O}/KRKN`, O)).toBe('KRKN');
    expect(roomFrom(`${O}/krkn/`, O)).toBe('KRKN');
  });

  it('ignores other sites, other paths and junk', () => {
    expect(roomFrom('https://evil.example/KRKN', O)).toBeNull();
    expect(roomFrom(`${O}/KRKN/tv`, O)).toBeNull();
    expect(roomFrom(`${O}/KR1N`, O)).toBeNull();
    expect(roomFrom('WIFI:S:home;T:WPA;P:x;;', O)).toBeNull();
    expect(roomFrom('javascript:alert(1)', O)).toBeNull();
  });

  it('shape-checks Knock payloads', () => {
    expect(knockCode(bytes(' krkn\n'))).toBe('KRKN');
    expect(knockCode(bytes('KRKNX'))).toBeNull();
    expect(knockCode(bytes('../x'))).toBeNull();
  });
});
