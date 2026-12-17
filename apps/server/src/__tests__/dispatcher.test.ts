import { describe, expect, it } from 'vitest';
import { createDemoStore } from '../store/memory-store.js';
import {
  parseOrchestratorTrigger,
  planDispatch,
  validateSpeakingToken,
  recordAgentCooldown,
} from '../orchestrator/dispatcher.js';

describe('Dispatcher', () => {
  it('stays passive on normal human messages without @looby or agent mentions', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;

    expect(parseOrchestratorTrigger('Hey everyone, does 5pm work for dinner?', room.agents)).toBeNull();
  });

  it('activates on @looby or direct @agent-handle mention', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;

    const byLooby = parseOrchestratorTrigger('@looby compare train vs flight costs', room.agents);
    expect(byLooby).not.toBeNull();
    expect(byLooby?.targetAgentIds.length).toBeGreaterThanOrEqual(2);

    const byHandle = parseOrchestratorTrigger('@lucas-scout check train tickets', room.agents);
    expect(byHandle).not.toBeNull();
    expect(byHandle?.targetAgentIds).toEqual(['agt_lucas_scout']);
  });

  it('enforces maxAgentsPerTask speaking-token cap (3 to 5 limit)', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.dispatcherPolicy.maxAgentsPerTask = 2;

    // Add 3 extra enabled agents so 5 total are active
    for (let i = 1; i <= 3; i++) {
      store.upsertAgent(room.id, {
        ownerId: 'usr_maya',
        name: `Extra Agent ${i}`,
        handle: `extra-${i}`,
        specialty: 'Helper',
        adapterType: 'demo',
        enabled: true,
      });
    }

    const plan = planDispatch(room, {
      id: 'msg_test_1',
      roomId: room.id,
      kind: 'human',
      authorId: 'usr_lucas',
      authorName: 'Lucas',
      content: '@looby plan our Friday schedule',
      createdAt: new Date().toISOString(),
    });

    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.requests).toHaveLength(2);
      expect(new Set(plan.requests.map((r) => r.speaking_token)).size).toBe(2);
    }
  });

  it('enforces per-agent cooldown and prompt deduplication anti-spam', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.dispatcherPolicy.cooldownMs = 5000;
    room.dispatcherPolicy.dedupeWindowMs = 5000;

    const now = Date.now();
    const msg1 = {
      id: 'msg_dup_1',
      roomId: room.id,
      kind: 'human' as const,
      authorId: 'usr_lucas',
      authorName: 'Lucas',
      content: '@looby summarize our budget',
      createdAt: new Date(now).toISOString(),
    };

    const first = planDispatch(room, msg1, now);
    expect(first.ok).toBe(true);
    if (first.ok) {
      for (const req of first.requests) {
        recordAgentCooldown(room, req.agent_id, now);
      }
    }

    // Immediate duplicate prompt within dedupeWindowMs
    const duplicate = planDispatch(
      room,
      { ...msg1, id: 'msg_dup_2', createdAt: new Date(now + 200).toISOString() },
      now + 200,
    );
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe('DUPLICATE');
    }

    // Different prompt while agents are still on cooldown
    const cooldownBlocked = planDispatch(
      room,
      {
        ...msg1,
        id: 'msg_cool_1',
        content: '@looby find hotel options near Baixa',
        createdAt: new Date(now + 400).toISOString(),
      },
      now + 400,
    );
    expect(cooldownBlocked.ok).toBe(false);
    if (!cooldownBlocked.ok) {
      expect(cooldownBlocked.code).toBe('COOLDOWN');
    }
  });

  it('pauses dispatching when group token budget is reached', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.tokenBudget.limitTokens = 1000;
    room.tokenBudget.usedTokens = 1000;
    room.tokenBudget.paused = true;

    const plan = planDispatch(room, {
      id: 'msg_budget_1',
      roomId: room.id,
      kind: 'human',
      authorId: 'usr_lucas',
      authorName: 'Lucas',
      content: '@looby check flights',
      createdAt: new Date().toISOString(),
    });

    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.code).toBe('BUDGET_PAUSED');
    }
  });

  it('rejects unsolicited or forged speaking tokens', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    const plan = planDispatch(room, {
      id: 'msg_spk_1',
      roomId: room.id,
      kind: 'human',
      authorId: 'usr_lucas',
      authorName: 'Lucas',
      content: '@lucas-scout check train times',
      createdAt: new Date().toISOString(),
    });

    expect(plan.ok).toBe(true);
    if (plan.ok) {
      const req = plan.requests[0]!;
      expect(validateSpeakingToken(room, req.task_id, req.speaking_token)).toBe(true);
      expect(validateSpeakingToken(room, req.task_id, 'spk_forged')).toBe(false);
    }
  });
});
