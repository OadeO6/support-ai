// Everything the AI can do. Which of it depends on where it is and why it was woken.
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { boardTools } from './board.ts';
import { chatTools } from './chat.ts';
import { instructionTools } from './instructions.ts';
import type { RunContext } from './kit.ts';
import { learnTools } from './learn.ts';
import { lookTools } from './look.ts';

export { issueText, type Links, type RunContext } from './kit.ts';

const ALWAYS = ['search', 'open', 'update_memory', 'learn'];
/** Looking back can't write in a chat, react, or change the board. */
const LOOKING_BACK = ['leave_question', 'tell_admin'];
const TAKING_PART = ['create_issue', 'update_issue', 'send_message', 'react', 'wake_me', 'cancel_wake_up', 'confirm_learning'];
/** Its own records and the instructions belong to the admin. To them it says itself what is wrong with their words. */
const WITH_ADMIN = ['my_records', 'draft_instructions', 'show_draft', 'finish_draft'];
const WITHOUT_ADMIN = ['tell_admin'];

export function buildTools(run: RunContext): AgentTool<any>[] {
  const here = new Set([...ALWAYS, ...(run.lookingBack ? LOOKING_BACK : TAKING_PART), ...(run.sight.withAdmin ? WITH_ADMIN : WITHOUT_ADMIN), ...(run.skills.length > 0 ? ['read_skill'] : [])]);
  return [lookTools, boardTools, chatTools, learnTools, instructionTools].flatMap((tools) => tools(run)).filter((tool) => here.has(tool.name));
}
