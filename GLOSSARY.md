# Support Assistant

The language used for the assistant and for its first project, supporting people attending the camp.

## Structure

**Bot**:
The AI that takes part in a project's interfaces, under a name the project gives it. On screens it is called the assistant.

**Application**:
The software itself, which holds projects and what is common to all of them.
_Avoid_: Platform, system

**Project**:
A self-contained space for one team or event, holding its own interfaces, people, issues, rules and knowledge.
_Avoid_: Workspace, tenant, organisation

**Published**:
The state of a project whose bot is live. It needs at least one interface.
_Avoid_: Active

**Interface**:
One place where the bot may take part: a registered group or private chat, the web or the terminal. Each has its own instruction set and rule set.
_Avoid_: Channel, chat, screen

**Web**, **Terminal**:
The two interfaces every project starts with, where its admin talks to the bot.
_Avoid_: Web chat, console

**Instruction Set**:
The complete text that tells the bot what a project or an interface is for and what is expected of it there. Followed with judgement.
_Avoid_: Brief, prompt, guidelines

**Rule Set**:
The few things that must always or never happen in a project or an interface, apart from its instruction set.
_Avoid_: Guardrails

**Rule**:
One sentence or short paragraph in a rule set, known by a number such as R4.
_Avoid_: Policy

**Draft**:
Proposed changes to a project's instruction sets and rule sets. It has no effect until the admin accepts it.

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
One tracked problem that someone brought, known by a number such as #042. It can be about anything.
_Avoid_: Ticket, case, complaint

**Description**:
What an issue is about, in plain words, as it is understood now.

**Detail**:
One fact about an issue, as a label and a value, such as "Payment reference: 88213". No label is decided beforehand.
_Avoid_: Field, property

**Label**:
A word or two that groups issues of a kind, in the project's own words.
_Avoid_: Type, category, tag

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

**Waiting For**:
Something an issue can't go on without, such as a missing detail or an approval, who must provide it, and since when.
_Avoid_: Blocker

**Duplicate**:
A second report of the same person's same problem. Different people with the same problem are not duplicates.

**Main Issue**:
An issue that stands for the shared cause behind several people's issues.
_Avoid_: Parent, incident, problem ticket

**Assignee**:
The engineer currently responsible for an issue.

**Issue Board**:
The team's view of all issues with their status, assignee and what they wait for.

**Issue Log**:
The dated record of everything that happened to one issue, whether by the bot or a person. It is not a place to chat.
_Avoid_: Thread

## Knowledge

**Playbook**:
A skill for one kind of issue, which the bot writes and improves as it learns. Shown to people simply as a skill.
_Avoid_: Procedure, workflow

**Skill**:
How to do something well, which the bot reads when it needs it.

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
