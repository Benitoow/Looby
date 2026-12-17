import { describe, expect, it } from 'vitest';
import { sanitizeOutputs } from './sanitize.js';

describe('sanitizeOutputs', () => {
  it('redacts OpenAI, Anthropic, GitHub, and Google API keys as high-severity leaks', () => {
    const raw = [
      'Here is the config:',
      'OPENAI_API_KEY=sk-proj-abc1234567890XYZdefghij',
      'ANTHROPIC=sk-ant-api03-secretvalue1234567890',
      'GITHUB=ghp_1234567890abcdef1234567890abcdef1234',
      'GOOGLE=AIzaSyDummyKeyValue12345678901234567',
    ].join('\n');

    const result = sanitizeOutputs(raw);

    expect(result.sanitizedText).not.toContain('sk-proj-abc1234567890XYZdefghij');
    expect(result.sanitizedText).not.toContain('sk-ant-api03-secretvalue1234567890');
    expect(result.sanitizedText).not.toContain('ghp_1234567890abcdef1234567890abcdef1234');
    expect(result.sanitizedText).not.toContain('AIzaSyDummyKeyValue12345678901234567');
    expect(result.sanitizedText).toContain('[REDACTED:SECRET]');
    expect(result.hasHighSeverityLeak).toBe(true);
    expect(result.totalRedacted).toBeGreaterThanOrEqual(4);
  });

  it('redacts Bearer tokens and generic key=value secrets', () => {
    const raw = 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def and webhook_secret="my_super_secret_99"';
    const result = sanitizeOutputs(raw);

    expect(result.sanitizedText).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
    expect(result.sanitizedText).not.toContain('my_super_secret_99');
    expect(result.hasHighSeverityLeak).toBe(true);
  });

  it('redacts personal emails and local Windows/POSIX file paths without flagging as credential leak', () => {
    const raw = 'Contact sarah.connor@gmail.com or open C:\\Users\\sarah\\Documents\\notes.md and /Users/lucas/Desktop/keys.txt';
    const result = sanitizeOutputs(raw);

    expect(result.sanitizedText).not.toContain('sarah.connor@gmail.com');
    expect(result.sanitizedText).not.toContain('C:\\Users\\sarah\\Documents\\notes.md');
    expect(result.sanitizedText).not.toContain('/Users/lucas/Desktop/keys.txt');
    expect(result.sanitizedText).toContain('[REDACTED:EMAIL]');
    expect(result.sanitizedText).toContain('[REDACTED:PATH]');
    expect(result.hasHighSeverityLeak).toBe(false);
    expect(result.totalRedacted).toBe(3);
  });

  it('redacts database connection URIs and private IPv4 addresses', () => {
    const raw = 'Connected to postgres://admin:pass123@10.0.4.21:5432/prod and http://192.168.1.44:8080/health';
    const result = sanitizeOutputs(raw);

    expect(result.sanitizedText).not.toContain('postgres://admin:pass123');
    expect(result.sanitizedText).not.toContain('192.168.1.44');
    expect(result.sanitizedText).toContain('[REDACTED:URI]');
    expect(result.sanitizedText).toContain('[REDACTED:IP]');
    expect(result.hasHighSeverityLeak).toBe(true);
  });

  it('returns clean text unchanged when no sensitive content is present', () => {
    const clean = 'We can take the 17:15 Alfa Pendular train to Lisbon for EUR 38 per person.';
    const result = sanitizeOutputs(clean);

    expect(result.sanitizedText).toBe(clean);
    expect(result.redactions).toEqual([]);
    expect(result.totalRedacted).toBe(0);
    expect(result.hasHighSeverityLeak).toBe(false);
  });
});
