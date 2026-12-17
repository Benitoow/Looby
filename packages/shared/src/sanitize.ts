import type { RedactionCategory, RedactionItem, SanitizeResult } from './protocol.js';

interface SanitizeRule {
  category: RedactionCategory;
  label: string;
  highSeverity: boolean;
  pattern: RegExp;
  replace: (...args: string[]) => string;
}

const RULES: SanitizeRule[] = [
  {
    category: 'connection_uri',
    label: 'Connection URI',
    highSeverity: true,
    pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s"'`<>]+/gi,
    replace: () => '[REDACTED:URI]',
  },
  {
    category: 'api_key',
    label: 'API key',
    highSeverity: true,
    pattern:
      /\b(?:oc_sk_[A-Za-z0-9_-]{12,}|sk-or-v1-[A-Za-z0-9_-]{16,}|sk-(?:proj|ant|live|test)-[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{25,}|xox[baprs]-[0-9A-Za-z-]{10,}|AKIA[0-9A-Z]{16})\b/g,
    replace: () => '[REDACTED:SECRET]',
  },
  {
    category: 'bearer_token',
    label: 'Bearer / secret token',
    highSeverity: true,
    pattern: /\b(Bearer\s+)([A-Za-z0-9._~+/=-]{12,})/gi,
    replace: (_match, prefix) => `${prefix}[REDACTED:SECRET]`,
  },
  {
    category: 'api_key',
    label: 'Secret assignment',
    highSeverity: true,
    pattern:
      /\b([A-Za-z0-9_]*(?:api_?key|secret|token|password|passwd|auth_key)[A-Za-z0-9_]*\s*[:=]\s*["']?)(?!\[REDACTED:)([^\s"',;]{8,})(["']?)/gi,
    replace: (_match, prefix, _val, suffix) => `${prefix}[REDACTED:SECRET]${suffix ?? ''}`,
  },
  {
    category: 'email',
    label: 'Email address',
    highSeverity: false,
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replace: () => '[REDACTED:EMAIL]',
  },
  {
    category: 'local_path',
    label: 'Local file path',
    highSeverity: false,
    pattern:
      /(?:file:\/\/[^\s"'`<>]+|[A-Za-z]:\\(?:Users|Documents and Settings|ProgramData|home|Projects|Code|Desktop|Documents)[^\s"'`<>]*|(?:\/(?:Users|home|var\/folders|private\/var|mnt\/[a-z])\/[^\s"'`<>]+))/gi,
    replace: () => '[REDACTED:PATH]',
  },
  {
    category: 'private_ip',
    label: 'Private IP address',
    highSeverity: false,
    pattern: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(?::\d{1,5})?\b/g,
    replace: () => '[REDACTED:IP]',
  },
];

/**
 * Deterministic Airlock sanitizer for agent inputs and outputs.
 * Redacts credentials, tokens, emails, local paths, connection URIs, and private IPs
 * at the egress/ingress boundary while preserving surrounding human-readable text.
 */
export function sanitizeOutputs(input: string): SanitizeResult {
  if (!input) {
    return {
      sanitizedText: input,
      redactions: [],
      totalRedacted: 0,
      hasHighSeverityLeak: false,
    };
  }

  let sanitizedText = input;
  const counts = new Map<RedactionCategory, { label: string; count: number; highSeverity: boolean }>();

  for (const rule of RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let ruleMatches = 0;

    sanitizedText = sanitizedText.replace(regex, (...args: unknown[]) => {
      const fullMatch = String(args[0] ?? '');
      if (fullMatch.includes('[REDACTED:')) {
        return fullMatch;
      }
      ruleMatches += 1;
      const stringArgs = args.filter((v): v is string => typeof v === 'string');
      return rule.replace(...stringArgs);
    });

    if (ruleMatches > 0) {
      const existing = counts.get(rule.category);
      if (existing) {
        existing.count += ruleMatches;
        existing.highSeverity = existing.highSeverity || rule.highSeverity;
      } else {
        counts.set(rule.category, {
          label: rule.label,
          count: ruleMatches,
          highSeverity: rule.highSeverity,
        });
      }
    }
  }

  const redactions: RedactionItem[] = [];
  let totalRedacted = 0;
  let hasHighSeverityLeak = false;

  for (const [category, info] of counts.entries()) {
    redactions.push({
      category,
      label: info.label,
      count: info.count,
    });
    totalRedacted += info.count;
    if (info.highSeverity) {
      hasHighSeverityLeak = true;
    }
  }

  return {
    sanitizedText,
    redactions,
    totalRedacted,
    hasHighSeverityLeak,
  };
}
