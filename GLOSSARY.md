# Support Assistant

The language used for the assistant and for its first project, supporting people attending the camp.

## Structure

**Application**:
The assistant itself, which holds projects and what is common to all of them.
_Avoid_: Platform, system

**Project**:
A self-contained space for one team or event, holding its own interfaces, people, issues, rules and knowledge.
_Avoid_: Workspace, tenant, organisation

**Published**:
The state of a project whose bot is live. It needs at least one interface.
_Avoid_: Active

**Interface**:
One registered group or direct chat that the bot may use, with a stated purpose and its own rules.
_Avoid_: Channel, screen

**Instruction Set**:
Everything a project's admin writes to guide the bot: briefs, rules, guardrails, playbooks, reference, timings and examples.
_Avoid_: Prompt, starter package

**Brief**:
A short plain-word description of a project or an interface: what it is, who is there and what we want.

**Rule**:
One situation and what the bot should do in it.
_Avoid_: Policy, guideline

**Inspector**:
A separate AI session the admin can ask about what the bot did and why.

**Wake-up**:
Something that makes the bot act without a new message, such as a check-back, a schedule or the heartbeat.

**Connection**:
Access to an outside system, which gives a project more tools.

**Simulator**:
A stand-in for WhatsApp where one person can write as many different people.

**Identity**:
One simulated WhatsApp user, with a name and number.
_Avoid_: Account, persona

**Admin Interface**:
An interface where the bot asks trusted people for guidance and takes instructions.

## People

**Area Council**:
A regional division of the organisation that sends people to the camp.
_Avoid_: Region, branch

**Delegate**:
A person attending the camp on behalf of an area council.
_Avoid_: Attendee, user

**Leader**:
A person who leads an area council. They may submit issues for its delegates, and some issues need their go-ahead.

**Submitter**:
The person who raised an issue. They may be raising it for someone else.
_Avoid_: Reporter, customer, complainant

**Engineer**:
A team member who resolves issues.
_Avoid_: Resolver, agent, support staff

**User**:
Someone who can sign in to the dashboard. A user can be linked to a person in several projects.

**Person**:
Someone in one project, with a name and description. They can be linked to a user, a WhatsApp number, or both.
_Avoid_: Contact, member

**Admin**:
The one person who runs a project and guides the bot.

**Team Member**:
A person marked as part of the project's team, who may instruct the bot.

**Group Lead**:
The person an interface's instructions name as responsible for assigning issues in that group.
_Avoid_: Team lead, group leader

**Head**:
A person with authority to approve or reject certain requests.
_Avoid_: Boss

**Approver**:
A head or leader whose go-ahead a particular issue needs. An issue may need more than one.

## Work

**Issue**:
One tracked problem with a person's ticket, payment or camp ID, known by a number such as #042.
_Avoid_: Ticket, case, complaint

**Ticket**:
What a person buys to attend the camp. Never a support request.
_Avoid_: Pass, registration

**Camp ID**:
The identifier issued to a person for the camp.

**Approval**:
An approver's recorded yes or no to a specific request on an issue.
_Avoid_: Permission, sign-off

**One-time Go-ahead**:
An approval that covers one issue only and says nothing about the next one.
_Avoid_: Exception

**Blocker**:
Something an issue is waiting for, such as a missing detail or an approval, and who must provide it.

**Duplicate**:
A second report of the same person's same problem. Different people with the same problem are not duplicates.

**Main Issue**:
An issue that stands for the shared cause behind several people's issues.
_Avoid_: Parent, incident, problem ticket

**Assignee**:
The engineer currently responsible for an issue.

**Issue Board**:
The team's view of all issues with their status, blockers and assignee.

**Issue Log**:
The dated record of everything that happened to one issue, whether by the bot or a person. It is not a place to chat.
_Avoid_: Thread

## Knowledge

**Playbook**:
How to handle one kind of issue. The admin can write one, and the bot writes and improves its own.
_Avoid_: Procedure, workflow

**Guardrail**:
A limit the bot can never cross, enforced by code.

**Lesson**:
One thing the bot has learned, wherever it is kept: a playbook step or a memory item.

**Project Memory**:
What the bot keeps about how the whole project works. Written by the bot, for the bot.

**Interface Memory**:
What the bot keeps about one chat, including people it met there who aren't in the project.

**Person Memory**:
What the bot keeps about someone registered in the project.

**Notice**:
Something true only for now, with an end date.

**Issue Memory**:
The AI's compact set of current facts about one issue, each with its source, and references to related issues, lessons and files. It holds what is true now, while the issue log holds what happened.
_Avoid_: Notes, brief

**Case Summary**:
The final version of an issue memory, once the issue is resolved and the cause and fix are known.
