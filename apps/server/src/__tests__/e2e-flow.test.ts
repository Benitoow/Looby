import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('Looby End-to-End Flow (API + Orchestrator + Airlock)', () => {
  it('completes full Dual-Surface flow: passive human chat -> @looby dispatch -> Airlock approve/edit -> single synthesis', async () => {
    const { app } = await createApp({ demoDelayMs: 5 });

    // 1. Passive human message triggers 0 agent tasks
    const humanRes = await app.inject({
      method: 'POST',
      url: '/api/rooms/room_lisbon/messages',
      payload: {
        authorId: 'usr_lucas',
        content: 'Hey Sarah, are we still aiming for Friday evening?',
      },
    });
    expect(humanRes.statusCode).toBe(201);

    const roomAfterHuman = await app.inject({
      method: 'GET',
      url: '/api/rooms/room_lisbon?viewerId=usr_lucas',
    });
    const body1 = roomAfterHuman.json();
    expect(body1.tasks).toHaveLength(0);

    // 2. Configure Sarah to Edit mode and Lucas to Approve mode
    await app.inject({
      method: 'PATCH',
      url: '/api/rooms/room_lisbon/policy',
      payload: { userId: 'usr_sarah', userApprovalMode: 'edit' },
    });

    // 3. Invoke @looby (causes parallel dispatch to Lucas's Scout + Sarah's Planner)
    const triggerRes = await app.inject({
      method: 'POST',
      url: '/api/rooms/room_lisbon/messages',
      payload: {
        authorId: 'usr_lucas',
        content: '@looby compare train vs flight and include my local notes',
      },
    });
    expect(triggerRes.statusCode).toBe(201);

    // Wait briefly for mock adapters to finish
    await new Promise((r) => setTimeout(r, 60));

    const sarahViewRes = await app.inject({
      method: 'GET',
      url: '/api/rooms/room_lisbon?viewerId=usr_sarah',
    });
    const sarahRoom = sarahViewRes.json();
    expect(sarahRoom.tasks.length).toBeGreaterThanOrEqual(2);

    const lucasTask = sarahRoom.tasks.find((t: { ownerId: string }) => t.ownerId === 'usr_lucas');
    const sarahTask = sarahRoom.tasks.find((t: { ownerId: string }) => t.ownerId === 'usr_sarah');
    expect(lucasTask.status).toBe('awaiting_approval');
    expect(sarahTask.status).toBe('awaiting_approval');

    // Privacy invariant: Sarah cannot see Lucas's unapproved draft
    expect(lucasTask.sanitizedOutput).toBeUndefined();
    expect(sarahTask.sanitizedOutput).toBeDefined();
    // Sanitization invariant: leaked credentials/paths in demo leak prompt were masked
    expect(sarahTask.sanitizedOutput).not.toContain('sk-proj-');

    // 4. Lucas approves his task; Sarah edits & sends hers
    const approveLucas = await app.inject({
      method: 'POST',
      url: `/api/rooms/room_lisbon/tasks/${lucasTask.taskId}/decision`,
      payload: { actorUserId: 'usr_lucas', decision: 'approve' },
    });
    expect(approveLucas.statusCode).toBe(200);

    const editSarah = await app.inject({
      method: 'POST',
      url: `/api/rooms/room_lisbon/tasks/${sarahTask.taskId}/decision`,
      payload: {
        actorUserId: 'usr_sarah',
        decision: 'edit',
        editedText: 'Sarah confirmed: Alfa Pendular train at 17:15 is best for 4 travelers.',
      },
    });
    expect(editSarah.statusCode).toBe(200);

    // 5. Verify Orchestrator posted ONE clean synthesis card
    const finalRoomRes = await app.inject({
      method: 'GET',
      url: '/api/rooms/room_lisbon?viewerId=usr_lucas',
    });
    const finalRoom = finalRoomRes.json();
    const synthesisMessages = finalRoom.messages.filter(
      (m: { kind: string }) => m.kind === 'orchestrator_synthesis',
    );
    expect(synthesisMessages).toHaveLength(1);
    expect(synthesisMessages[0].content).toContain('Alfa Pendular train at 17:15');
    expect(finalRoom.tokenBudget.usedTokens).toBeGreaterThan(0);

    await app.close();
  });

  it('auto-synthesizes low-risk YOLO flow and handles async webhook callbacks with speaking-token replay protection', async () => {
    const { app, store } = await createApp({ demoDelayMs: 5, defaultCooldownMs: 0 });

    // Enable YOLO on room_lisbon
    await app.inject({
      method: 'PATCH',
      url: '/api/rooms/room_lisbon/policy',
      payload: { defaultApprovalMode: 'yolo' },
    });

    const triggerRes = await app.inject({
      method: 'POST',
      url: '/api/rooms/room_lisbon/messages',
      payload: {
        authorId: 'usr_lucas',
        content: '@looby compare train vs flight prices',
      },
    });
    expect(triggerRes.statusCode).toBe(201);

    await new Promise((r) => setTimeout(r, 60));

    const roomAfterYolo = await app.inject({
      method: 'GET',
      url: '/api/rooms/room_lisbon?viewerId=usr_lucas',
    });
    const yoloBody = roomAfterYolo.json();
    const synthesis = yoloBody.messages.filter((m: { kind: string }) => m.kind === 'orchestrator_synthesis');
    expect(synthesis).toHaveLength(1);

    // Test async webhook callback + speaking token replay rejection
    const room = store.getRoom('room_lisbon')!;
    const pendingTask = {
      taskId: 'tsk_async_cb_1',
      batchId: 'bat_async_1',
      roomId: room.id,
      agentId: 'agt_lucas_scout',
      agentName: "Lucas's Budget Scout",
      ownerId: 'usr_lucas',
      ownerName: 'Lucas',
      speakingToken: 'spk_async_valid',
      status: 'running' as const,
      riskLevel: 'low' as const,
      approvalModeApplied: 'yolo' as const,
      downgradedFromYolo: false,
      contextSlice: {
        room_id: room.id,
        room_name: room.name,
        trigger_author: 'Lucas',
        trigger_prompt: 'Async check',
        recent_messages: [],
        max_output_chars: 900,
      },
      expectedOutput: {
        format: 'markdown_concise' as const,
        language: 'en',
        instructions: 'Brief.',
      },
      redactions: [],
      hasHighSeverityLeak: false,
      tokensUsed: 0,
      estimatedCostUsd: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    room.tasks.push(pendingTask);
    room.speakingTokenLeases[pendingTask.taskId] = pendingTask.speakingToken;

    const cbOk = await app.inject({
      method: 'POST',
      url: '/api/agents/callback',
      payload: {
        protocol_version: 'looby.v1',
        task_id: pendingTask.taskId,
        speaking_token: 'spk_async_valid',
        status: 'completed',
        output: 'Async callback result received cleanly.',
        usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
      },
    });
    expect(cbOk.statusCode).toBe(200);

    // Replaying the same speaking token must be rejected
    const cbReplay = await app.inject({
      method: 'POST',
      url: '/api/agents/callback',
      payload: {
        protocol_version: 'looby.v1',
        task_id: pendingTask.taskId,
        speaking_token: 'spk_async_valid',
        status: 'completed',
        output: 'Replay spam',
      },
    });
    expect(cbReplay.statusCode).toBe(400);

    await app.close();
  });
});
