import { describe, expect, it } from 'vitest';
import { createDemoStore, projectRoomForViewer } from '../store/memory-store.js';
import { evaluateAgentOutput, applyOwnerDecision } from '../orchestrator/airlock.js';
import type { AgentTaskRecord } from '../store/memory-store.js';

function createPendingTask(ownerId = 'usr_sarah', riskLevel: 'low' | 'medium' | 'high' = 'low'): AgentTaskRecord {
  const now = new Date().toISOString();
  return {
    taskId: 'tsk_test_airlock_1',
    batchId: 'bat_test_1',
    roomId: 'room_lisbon',
    agentId: ownerId === 'usr_sarah' ? 'agt_sarah_planner' : 'agt_lucas_scout',
    agentName: ownerId === 'usr_sarah' ? "Sarah's Itinerary Agent" : "Lucas's Budget Scout",
    ownerId,
    ownerName: ownerId === 'usr_sarah' ? 'Sarah' : 'Lucas',
    speakingToken: 'spk_secret_lease_1',
    status: 'running',
    riskLevel,
    approvalModeApplied: 'approve',
    downgradedFromYolo: false,
    contextSlice: {
      room_id: 'room_lisbon',
      room_name: 'Weekend Trip: Lisbon',
      trigger_author: 'Lucas',
      trigger_prompt: 'Check train options',
      recent_messages: [],
      max_output_chars: 900,
    },
    expectedOutput: {
      format: 'markdown_concise',
      language: 'en',
      instructions: 'Keep it brief.',
    },
    redactions: [],
    hasHighSeverityLeak: false,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    createdAt: now,
    updatedAt: now,
  };
}

describe('Privacy Airlock (Approve / Edit / YOLO & Zero-Leak)', () => {
  it('holds output in awaiting_approval under default Approve mode and hides draft from other members', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    const agent = room.agents.find((a) => a.id === 'agt_sarah_planner')!;
    const task = createPendingTask('usr_sarah');
    room.tasks.push(task);

    evaluateAgentOutput({
      room,
      agent,
      task,
      rawOutput: 'Meet at Lisbon Santa Apolonia. Contact sarah@gmail.com',
      tokensUsed: 250,
    });

    expect(task.status).toBe('awaiting_approval');
    expect(task.sanitizedOutput).toContain('[REDACTED:EMAIL]');
    expect(task.sanitizedOutput).not.toContain('sarah@gmail.com');

    // Zero-Leak projection check: Sarah sees draft, Lucas does NOT!
    const sarahView = projectRoomForViewer(room, 'usr_sarah');
    const lucasView = projectRoomForViewer(room, 'usr_lucas');
    expect(sarahView.tasks.find((t) => t.taskId === task.taskId)?.sanitizedOutput).toContain('Lisbon');
    expect(lucasView.tasks.find((t) => t.taskId === task.taskId)?.sanitizedOutput).toBeUndefined();
  });

  it('allows owner to Approve or Block, and rejects non-owner attempts', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    const agent = room.agents.find((a) => a.id === 'agt_sarah_planner')!;
    const task = createPendingTask('usr_sarah');
    room.tasks.push(task);

    evaluateAgentOutput({ room, agent, task, rawOutput: 'Train costs EUR 38.', tokensUsed: 150 });

    expect(() =>
      applyOwnerDecision({
        room,
        taskId: task.taskId,
        actorUserId: 'usr_lucas',
        decision: 'approve',
      }),
    ).toThrow(/owner/i);

    const approved = applyOwnerDecision({
      room,
      taskId: task.taskId,
      actorUserId: 'usr_sarah',
      decision: 'approve',
    });
    expect(approved.status).toBe('approved');
  });

  it('supports Edit mode and re-sanitizes owner edits before approval', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.userApprovalOverrides['usr_sarah'] = 'edit';
    const agent = room.agents.find((a) => a.id === 'agt_sarah_planner')!;
    const task = createPendingTask('usr_sarah');
    room.tasks.push(task);

    evaluateAgentOutput({ room, agent, task, rawOutput: 'Draft itinerary', tokensUsed: 120 });
    expect(task.status).toBe('awaiting_approval');
    expect(task.approvalModeApplied).toBe('edit');

    const edited = applyOwnerDecision({
      room,
      taskId: task.taskId,
      actorUserId: 'usr_sarah',
      decision: 'edit',
      editedText: 'Edited plan: use my key sk-proj-secret1234567890abcd for booking',
    });

    expect(edited.status).toBe('approved');
    expect(edited.sanitizedOutput).not.toContain('sk-proj-secret1234567890abcd');
    expect(edited.sanitizedOutput).toContain('[REDACTED:SECRET]');
    expect(edited.hasHighSeverityLeak).toBe(true);
  });

  it('auto-approves low-risk clean output under YOLO, but downgrades high-risk or secret leaks to Approve', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.defaultApprovalMode = 'yolo';
    const agent = room.agents.find((a) => a.id === 'agt_sarah_planner')!;

    // 1. Clean + low risk -> auto-approved
    const cleanLowTask = createPendingTask('usr_sarah', 'low');
    cleanLowTask.taskId = 'tsk_yolo_clean';
    room.tasks.push(cleanLowTask);
    evaluateAgentOutput({ room, agent, task: cleanLowTask, rawOutput: 'Train departs at 17:15.', tokensUsed: 100 });
    expect(cleanLowTask.status).toBe('yolo_approved');
    expect(cleanLowTask.downgradedFromYolo).toBe(false);

    // 2. High-severity leak -> downgraded to Approve
    const leakyTask = createPendingTask('usr_sarah', 'low');
    leakyTask.taskId = 'tsk_yolo_leak';
    room.tasks.push(leakyTask);
    evaluateAgentOutput({
      room,
      agent,
      task: leakyTask,
      rawOutput: 'Here is token sk-proj-1234567890abcdef123456',
      tokensUsed: 100,
    });
    expect(leakyTask.status).toBe('awaiting_approval');
    expect(leakyTask.downgradedFromYolo).toBe(true);

    // 3. High-risk task -> downgraded to Approve
    const highRiskTask = createPendingTask('usr_sarah', 'high');
    highRiskTask.taskId = 'tsk_yolo_highrisk';
    room.tasks.push(highRiskTask);
    evaluateAgentOutput({
      room,
      agent,
      task: highRiskTask,
      rawOutput: 'Confirmed transfer request.',
      tokensUsed: 100,
    });
    expect(highRiskTask.status).toBe('awaiting_approval');
    expect(highRiskTask.downgradedFromYolo).toBe(true);
  });

  it('auto-pauses the group token budget when cumulative usage hits limit', () => {
    const store = createDemoStore();
    const room = store.getRoom('room_lisbon')!;
    room.tokenBudget.limitTokens = 500;
    room.tokenBudget.usedTokens = 350;
    const agent = room.agents.find((a) => a.id === 'agt_sarah_planner')!;
    const task = createPendingTask('usr_sarah');
    room.tasks.push(task);

    evaluateAgentOutput({ room, agent, task, rawOutput: 'Done.', tokensUsed: 200 });

    expect(room.tokenBudget.usedTokens).toBe(550);
    expect(room.tokenBudget.paused).toBe(true);
  });
});
