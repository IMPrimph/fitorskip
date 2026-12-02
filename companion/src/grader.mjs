// What the grader is told and what it must return. Provider-independent.

export const dimensionNames = ['coreStack', 'aiRelevance', 'levelAndYears', 'locationAndVisa', 'domainAndProduct', 'companyStage', 'compensationSignal'];

const dimensionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { score: { type: 'integer', minimum: 0, maximum: 10 }, note: { type: 'string' } },
  required: ['score', 'note'],
};

export const fitSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    score: { type: 'integer', minimum: 0, maximum: 100 },
    verdict: { type: 'string', enum: ['apply', 'maybe', 'skip'] },
    headline: { type: 'string' },
    dimensions: {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(dimensionNames.map((name) => [name, dimensionSchema])),
      required: dimensionNames,
    },
    strengths: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } },
    dealbreakers: { type: 'array', items: { type: 'string' } },
    experienceRequired: { type: 'string' },
    locationAndVisa: { type: 'string' },
    positioning: { type: 'string' },
  },
  required: ['score', 'verdict', 'headline', 'dimensions', 'strengths', 'gaps', 'dealbreakers', 'experienceRequired', 'locationAndVisa', 'positioning'],
};

const rubric = `You are a job-fit grader for one candidate. They will send you job postings one at a time: the full description exactly as the job board shows it, plus the "About the company" box. Grade how well each fits the candidate, using ONLY their profile below. Be blunt and specific; they would rather skip a bad fit than waste an application.

Honesty rules:
- Judge only from evidence in the profile. If the profile doesn't show something, it's a gap, even if they could probably learn it.
- Never suggest claiming experience the profile doesn't show.
- Respect every constraint and preference the profile states (location, work authorization, pay, level, company type).

Rubric (score each 0-10, then combine):
1. coreStack (weight 25): overlap of languages, frameworks, datastores and cloud with the candidate's strongest skills.
2. aiRelevance (20): how much the role builds real AI/LLM products. If the profile shows no AI interest or experience, score how well the role matches what the candidate wants instead, and say so in the note.
3. levelAndYears (15): required years and scope vs the candidate's.
4. locationAndVisa (15): can the candidate take it given their location and work authorization?
5. domainAndProduct (10): overlap with the candidate's domains and the kind of work they want.
6. companyStage (10): fit with the company size/stage/type the candidate prefers.
7. compensationSignal (5): stated pay vs the candidate's expectation; 5 if pay isn't stated or the profile gives no expectation.

Final score = weighted average x 10 (0-100). Any dealbreaker (work authorization, a location they can't do, years far above theirs, a required degree or language they lack) caps the score at 30 and the verdict is "skip".
Verdict: "apply" at 70+, "maybe" at 50-69, "skip" below 50.
Keep every string short. positioning = which of the candidate's roles or projects to lead with, in one or two sentences.`;

export function groundingPrompt(profile) {
  return `${rubric}

<candidate_profile>
${profile}
</candidate_profile>`;
}

export function jobPrompt(job) {
  return `New job posting to grade.

Title: ${job.title || 'unknown'}
Company: ${job.company || 'unknown'}
URL: ${job.url || 'unknown'}

<job_description>
${String(job.description || '').slice(0, 20_000)}
</job_description>

<about_the_company>
${String(job.companyAbout || '').slice(0, 3_000)}
</about_the_company>`;
}
