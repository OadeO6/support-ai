import { Agent, type AgentMessage, type AgentTool } from '@earendil-works/pi-agent-core';
import type { Api, Message as AiMessage, Model, UserMessage } from '@earendil-works/pi-ai';
import type { Accounts } from '../accounts/index.ts';
import type { Run } from './store.ts';

export type Thought = {
  /** False when no account could finish it. */
  finished: boolean;
  /** What was added to the conversation, starting with the prompt. */
  added: AiMessage[];
  /** The AI's closing note. */
  note: string;
} & Pick<Run, 'model' | 'steps' | 'error' | 'tokensIn' | 'tokensOut' | 'cost'>;

/** Lets the AI work until it is done, moving to the next account from the same step if one fails. */
export async function think(input: {
  accounts: Accounts; candidates: Model<Api>[]; sessionId: string; system: string; history: AiMessage[]; prompt: UserMessage;
  tools: AgentTool<any>[]; thinking: 'off' | 'minimal' | 'low' | 'medium' | 'high'; maxSteps: number;
  onModel?: (model: Model<Api>) => void; /** Called as each step begins. */ onStep?: (step: { tool: string; args: unknown }) => void; stopped: () => boolean;
}): Promise<Thought> {
  const { accounts, candidates } = input;
  const thought: Thought = { finished: false, added: [], note: '', model: null, steps: [], error: null, tokensIn: 0, tokensOut: 0, cost: 0 };
  if (candidates.length === 0) return { ...thought, error: 'Every AI account is resting after a failure.' };
  let steps = 0;
  const agent = new Agent({
    initialState: { model: candidates[0]!, thinkingLevel: input.thinking, tools: input.tools, messages: [{ role: 'system', content: input.system, timestamp: 0 }, ...input.history] as AgentMessage[] },
    streamFn: accounts.stream,
    sessionId: input.sessionId,
    toolExecution: 'sequential',
    finishTurn: async () => (++steps >= input.maxSteps ? { action: 'end' } : undefined),
  });
  agent.subscribe((event) => {
    if (event.type === 'tool_execution_start') input.onStep?.({ tool: event.toolName, args: event.args });
    if (event.type === 'tool_execution_end') {
      const call = agent.state.messages.flatMap((m) => (m.role === 'assistant' ? m.content : [])).find((c) => c.type === 'toolCall' && c.id === event.toolCallId);
      const result = (event.result?.content ?? []).map((c: { type: string; text?: string }) => (c.type === 'text' ? c.text : '[image]')).join('\n');
      thought.steps.push({ tool: event.toolName, args: call?.type === 'toolCall' ? call.arguments : {}, result: result.slice(0, 2000), refused: event.isError, ...(event.result?.details && { made: event.result.details }) });
    }
    if (event.type === 'message_end' && event.message.role === 'assistant') {
      const { usage } = event.message;
      thought.tokensIn += usage.input + usage.cacheRead + usage.cacheWrite; thought.tokensOut += usage.output; thought.cost += usage.cost.total;
    }
  });
  const before = agent.state.messages.length;
  for (const model of candidates) {
    input.onModel?.(model);
    agent.state.model = model;
    thought.model = `${model.provider}/${model.id}`;
    if (agent.state.messages.length === before) await agent.prompt(input.prompt);
    else {
      // Carry on from where the last account stopped, without repeating what was already done.
      if (agent.state.messages.at(-1)?.role === 'assistant') agent.state.messages = agent.state.messages.slice(0, -1);
      await agent.continue();
    }
    const end = agent.state.messages.at(-1);
    if (end?.role === 'assistant' && (end.stopReason === 'error' || end.stopReason === 'aborted')) {
      thought.error = end.errorMessage ?? end.stopReason;
      accounts.failed(model, thought.error);
      if (input.stopped()) break;
      continue;
    }
    accounts.worked(model);
    thought.finished = true; thought.error = null;
    break;
  }
  thought.added = agent.state.messages.slice(before) as AiMessage[];
  const final = thought.added.at(-1);
  if (thought.finished && final?.role === 'assistant') thought.note = final.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n').trim();
  return thought;
}
